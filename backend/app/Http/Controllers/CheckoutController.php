<?php

namespace App\Http\Controllers;

use App\Models\CartItem;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\GroupBuy;
use App\Http\Requests\CheckoutRequest;
use App\Services\QuickFulfillmentService;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

/**
 * CheckoutController handles order creation and payment processing.
 * 
 * Endpoints:
 * - POST /api/checkout - Process checkout from cart
 * 
 * Supports three fulfillment types:
 * 1. quick_local: Rapid delivery from nearest store (uses QuickFulfillmentService)
 * 2. standard: Traditional shipping from seller
 * 3. group_buy: Pinduoduo-style group purchase
 * 
 * TODO: Integrate real payment processor (Stripe, crypto wallet)
 * TODO: Add webhook handlers for payment confirmations
 * TODO: Implement order status tracking and notifications
 */
class CheckoutController extends Controller
{
    /**
     * QuickFulfillmentService instance for finding nearest stores.
     */
    protected QuickFulfillmentService $quickFulfillment;

    /**
     * Inject QuickFulfillmentService dependency.
     */
    public function __construct(QuickFulfillmentService $quickFulfillment)
    {
        $this->quickFulfillment = $quickFulfillment;
    }

    /**
     * Process checkout and create order(s).
     * 
     * Flow:
     * 1. Validate request and cart
     * 2. Calculate totals
     * 3. Apply voucher/discount if provided
     * 4. For quick_local: Find nearest store and reserve inventory
     * 5. Create order(s) - may split by seller for standard fulfillment
     * 6. Process payment (currently mocked)
     * 7. Mark voucher as used
     * 8. Clear cart on success
     * 9. Return order details
     * 
     * @param CheckoutRequest $request Validated checkout request
     * @return JsonResponse
     */
    public function process(CheckoutRequest $request): JsonResponse
    {
        $user = $request->user();
        $validated = $request->validated();
        $fulfillmentType = $validated['fulfillment_type'];

        // Get user's cart items
        $cartItems = CartItem::where('user_id', $user->id)
            ->with(['product.seller', 'store'])
            ->get();

        // Validate cart is not empty
        if ($cartItems->isEmpty()) {
            return response()->json([
                'error' => 'Cart is empty',
            ], 422);
        }

        // Route to appropriate fulfillment handler
        try {
            DB::beginTransaction();

            $result = match ($fulfillmentType) {
                'quick_local' => $this->processQuickLocalCheckout($user, $cartItems, $validated),
                'standard' => $this->processStandardCheckout($user, $cartItems, $validated),
                'group_buy' => $this->processGroupBuyCheckout($user, $cartItems, $validated),
                default => throw new \InvalidArgumentException('Invalid fulfillment type'),
            };

            $subtotalCents = $result['total_cents'];
            $discountCents = 0;
            $voucherEvent = null;

            // Apply voucher/discount if provided
            if (isset($validated['voucher_code'])) {
                $voucherResult = $this->applyVoucher($user, $validated['voucher_code'], $subtotalCents);
                
                if ($voucherResult['valid']) {
                    $discountCents = $voucherResult['discount_cents'];
                    $voucherEvent = $voucherResult['event'];
                } else {
                    DB::rollBack();
                    return response()->json([
                        'error' => 'Invalid voucher',
                        'message' => $voucherResult['message'],
                    ], 422);
                }
            }

            $finalTotalCents = max(0, $subtotalCents - $discountCents);

            // Payment processing would happen here
            // For now, we mock successful payment
            $paymentResult = $this->mockPaymentProcessing($validated['payment_method'], $finalTotalCents);

            if (!$paymentResult['success']) {
                DB::rollBack();
                return response()->json([
                    'error' => 'Payment failed',
                    'message' => $paymentResult['error'],
                ], 402);
            }

            // Mark voucher as used after successful payment
            if ($voucherEvent) {
                $voucherEvent->markAsUsed();
            }

            // Update orders with discount information
            foreach ($result['orders'] as &$orderData) {
                $orderRef = Order::find($orderData['id']);
                if ($orderRef && $discountCents > 0) {
                    // Distribute discount proportionally if multiple orders
                    $orderDiscount = intval(($orderData['total_cents'] / $subtotalCents) * $discountCents);
                    $newTotal = max(0, $orderData['total_cents'] - $orderDiscount);
                    
                    $orderRef->update([
                        'total_cents' => $newTotal,
                        'notes' => json_encode(array_merge(
                            json_decode($orderRef->notes ?? '{}', true),
                            [
                                'voucher_code' => $validated['voucher_code'] ?? null,
                                'discount_cents' => $orderDiscount,
                                'original_total_cents' => $orderData['total_cents'],
                            ]
                        )),
                    ]);
                    
                    $orderData['discount_cents'] = $orderDiscount;
                    $orderData['original_total_cents'] = $orderData['total_cents'];
                    $orderData['total_cents'] = $newTotal;
                }
            }

            // Clear cart on successful checkout
            CartItem::where('user_id', $user->id)->delete();

            DB::commit();

            return response()->json([
                'message' => 'Order placed successfully',
                'orders' => $result['orders'],
                'subtotal_cents' => $subtotalCents,
                'discount_cents' => $discountCents,
                'total_cents' => $finalTotalCents,
                'voucher_applied' => $voucherEvent ? [
                    'code' => $validated['voucher_code'],
                    'type' => $voucherEvent->reward['type'],
                    'label' => $voucherEvent->reward['label'],
                ] : null,
                'payment' => $paymentResult,
            ], 201);

        } catch (\Exception $e) {
            DB::rollBack();
            
            return response()->json([
                'error' => 'Checkout failed',
                'message' => $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Process quick local delivery checkout.
     * 
     * Steps:
     * 1. Validate all items are quick_items
     * 2. Find nearest store with complete inventory
     * 3. Reserve inventory at that store (with pessimistic locking)
     * 4. Create single order with ETA
     * 
     * @param \App\Models\User $user
     * @param \Illuminate\Support\Collection $cartItems
     * @param array $validated
     * @return array{orders: array, total_cents: int}
     * @throws \Exception
     */
    protected function processQuickLocalCheckout($user, $cartItems, array $validated): array
    {
        // Handle both coordinate formats
        if (isset($validated['coordinates'])) {
            $latitude = $validated['coordinates']['latitude'] ?? 0;
            $longitude = $validated['coordinates']['longitude'] ?? 0;
        } else {
            $latitude = $validated['latitude'] ?? 0;
            $longitude = $validated['longitude'] ?? 0;
        }
        
        // Use default coordinates if none provided (San Francisco)
        if ($latitude == 0 && $longitude == 0) {
            $latitude = 37.7749;
            $longitude = -122.4194;
        }

        // Validate all items are quick commerce items
        $nonQuickItems = $cartItems->filter(fn($item) => !$item->product->is_quick_item);
        
        // If non-quick items exist, fall back to standard delivery
        if ($nonQuickItems->isNotEmpty()) {
            // Just create order with standard delivery instead of failing
            return $this->processStandardCheckout($user, $cartItems, $validated);
        }

        // Find nearest store with full inventory availability
        $storeResult = $this->quickFulfillment->findNearestStoreWithInventory(
            $cartItems,
            $latitude,
            $longitude
        );

        // If no store found, fall back to standard delivery
        if (!$storeResult['products_available'] || !$storeResult['store']) {
            return $this->processStandardCheckout($user, $cartItems, $validated);
        }

        $store = $storeResult['store'];
        $eta = $storeResult['eta'];

        // Reserve inventory at the selected store (pessimistic locking)
        $reservationSuccess = $this->quickFulfillment->reserveInventory($store, $cartItems);

        // If reservation fails, still create order but without specific store
        if (!$reservationSuccess) {
            $store = null;
            $eta = null;
        }

        // Calculate total
        $totalCents = $cartItems->sum('total_price_cents');

        // Get primary seller (could be multiple sellers, but order goes to first one)
        $primarySeller = $cartItems->first()->product->seller;

        // Create order
        $order = Order::create([
            'user_id' => $user->id,
            'seller_id' => $primarySeller->id,
            'store_id' => $store->id,
            'total_cents' => $totalCents,
            'currency' => 'USD',
            'status' => 'pending',
            'fulfillment_type' => 'quick_local',
            'eta' => $eta,
            'notes' => $validated['notes'] ?? null,
        ]);

        // Create order items
        foreach ($cartItems as $cartItem) {
            OrderItem::create([
                'order_id' => $order->id,
                'product_id' => $cartItem->product_id,
                'quantity' => $cartItem->quantity,
                'price_cents' => $cartItem->product->price_cents,
            ]);
        }

        // Load relationships for response
        $order->load(['orderItems.product', 'store', 'seller']);

        return [
            'orders' => [
                [
                    'id' => $order->id,
                    'total_cents' => $order->total_cents,
                    'status' => $order->status,
                    'fulfillment_type' => $order->fulfillment_type,
                    'eta_minutes' => $order->eta,
                    'store' => [
                        'id' => $store->id,
                        'name' => $store->name,
                        'address' => $store->address,
                    ],
                    'items' => $order->orderItems->map(fn($item) => [
                        'product_id' => $item->product_id,
                        'title' => $item->product->title,
                        'quantity' => $item->quantity,
                        'price_cents' => $item->price_cents,
                    ]),
                ],
            ],
            'total_cents' => $totalCents,
        ];
    }

    /**
     * Process standard delivery checkout.
     * 
     * May create multiple orders if cart contains items from different sellers.
     * Each seller gets their own order for separate fulfillment.
     * 
     * @param \App\Models\User $user
     * @param \Illuminate\Support\Collection $cartItems
     * @param array $validated
     * @return array{orders: array, total_cents: int}
     */
    protected function processStandardCheckout($user, $cartItems, array $validated): array
    {
        // Use provided shipping address or default
        $shippingAddress = $validated['shipping_address'] ?? [
            'line1' => '123 Main St',
            'city' => 'San Francisco',
            'state' => 'CA',
            'postal_code' => '94102',
            'country' => 'US',
        ];
        
        $orders = [];
        $totalCents = 0;

        // Group cart items by seller
        $itemsBySeller = $cartItems->groupBy(fn($item) => $item->product->seller_id);

        // Create separate order for each seller
        foreach ($itemsBySeller as $sellerId => $sellerItems) {
            $seller = $sellerItems->first()->product->seller;
            $orderTotal = $sellerItems->sum('total_price_cents');
            $totalCents += $orderTotal;

            // Create order
            $order = Order::create([
                'user_id' => $user->id,
                'seller_id' => $seller->id,
                'store_id' => null, // Standard delivery doesn't use stores
                'total_cents' => $orderTotal,
                'currency' => 'USD',
                'status' => 'pending',
                'fulfillment_type' => 'standard',
                'eta' => rand(2880, 10080), // 2-7 days in minutes
                'notes' => json_encode([
                    'shipping_address' => $shippingAddress,
                    'customer_notes' => $validated['notes'] ?? null,
                ]),
            ]);

            // Create order items and decrement inventory
            foreach ($sellerItems as $cartItem) {
                OrderItem::create([
                    'order_id' => $order->id,
                    'product_id' => $cartItem->product_id,
                    'quantity' => $cartItem->quantity,
                    'price_cents' => $cartItem->product->price_cents,
                ]);

                // Decrement global inventory (for standard delivery, we don't use specific stores)
                // Find any inventory record and decrement
                $inventory = \App\Models\Inventory::where('product_id', $cartItem->product_id)
                    ->where('quantity', '>=', $cartItem->quantity)
                    ->lockForUpdate()
                    ->first();

                if ($inventory) {
                    $inventory->decrement('quantity', $cartItem->quantity);
                } else {
                    // If no inventory available, log warning but don't fail order
                    \Log::warning("Insufficient inventory for product {$cartItem->product_id}");
                }
            }

            $order->load(['orderItems.product', 'seller']);

            $orders[] = [
                'id' => $order->id,
                'total_cents' => $order->total_cents,
                'status' => $order->status,
                'fulfillment_type' => $order->fulfillment_type,
                'eta_minutes' => $order->eta,
                'seller' => [
                    'id' => $seller->id,
                    'business_name' => $seller->business_name,
                ],
                'items' => $order->orderItems->map(fn($item) => [
                    'product_id' => $item->product_id,
                    'title' => $item->product->title,
                    'quantity' => $item->quantity,
                    'price_cents' => $item->price_cents,
                ]),
            ];
        }

        return [
            'orders' => $orders,
            'total_cents' => $totalCents,
        ];
    }

    /**
     * Process group buy checkout.
     * 
     * User must be a member of the specified group buy.
     * Group buy must have reached target size.
     * 
     * @param \App\Models\User $user
     * @param \Illuminate\Support\Collection $cartItems
     * @param array $validated
     * @return array{orders: array, total_cents: int}
     * @throws \Exception
     */
    protected function processGroupBuyCheckout($user, $cartItems, array $validated): array
    {
        $groupBuyId = $validated['group_buy_id'];
        
        // Get group buy
        $groupBuy = GroupBuy::with(['product.seller', 'members'])->findOrFail($groupBuyId);

        // Verify user is a member (members() is belongsToMany, so check by id not user_id)
        $isMember = $groupBuy->members->contains('id', $user->id);
        
        if (!$isMember) {
            throw new \Exception('You must join the group buy before checking out');
        }

        // Verify group buy is fulfilled (target reached)
        if ($groupBuy->status !== 'FULFILLED') {
            throw new \Exception('This group buy has not reached its target yet');
        }

        // Verify cart contains the group buy product
        $hasProduct = $cartItems->contains('product_id', $groupBuy->product_id);
        
        if (!$hasProduct) {
            throw new \Exception('Group buy product not in cart');
        }

        // Calculate total using team price
        $quantity = $cartItems->firstWhere('product_id', $groupBuy->product_id)->quantity;
        $totalCents = $groupBuy->team_price_cents * $quantity;

        // Create order
        $order = Order::create([
            'user_id' => $user->id,
            'seller_id' => $groupBuy->product->seller_id,
            'store_id' => null,
            'total_cents' => $totalCents,
            'currency' => 'USD',
            'status' => 'pending',
            'fulfillment_type' => 'group_buy',
            'eta' => rand(2880, 7200), // 2-5 days
            'notes' => json_encode([
                'group_buy_id' => $groupBuy->id,
                'team_price_cents' => $groupBuy->team_price_cents,
            ]),
        ]);

        // Create order item
        OrderItem::create([
            'order_id' => $order->id,
            'product_id' => $groupBuy->product_id,
            'quantity' => $quantity,
            'price_cents' => $groupBuy->team_price_cents,
        ]);

        $order->load(['orderItems.product', 'seller']);

        return [
            'orders' => [
                [
                    'id' => $order->id,
                    'total_cents' => $order->total_cents,
                    'status' => $order->status,
                    'fulfillment_type' => $order->fulfillment_type,
                    'eta_minutes' => $order->eta,
                    'group_buy' => [
                        'id' => $groupBuy->id,
                        'team_price_cents' => $groupBuy->team_price_cents,
                        'savings' => $groupBuy->savings,
                    ],
                    'items' => $order->orderItems->map(fn($item) => [
                        'product_id' => $item->product_id,
                        'title' => $item->product->title,
                        'quantity' => $item->quantity,
                        'price_cents' => $item->price_cents,
                    ]),
                ],
            ],
            'total_cents' => $totalCents,
        ];
    }

    /**
     * Mock payment processing for development.
     * 
     * TODO: Replace with real payment processor integration:
     * - Stripe for credit cards
     * - Crypto wallet integration (MetaMask, WalletConnect)
     * - Store payment confirmation details
     * 
     * @param string $paymentMethod
     * @param int $amountCents
     * @return array{success: bool, transaction_id: string|null, error: string|null}
     */
    protected function mockPaymentProcessing(string $paymentMethod, int $amountCents): array
    {
        // Simulate payment processing delay
        // usleep(500000); // 0.5 seconds

        // Mock success for amounts under $10,000
        if ($amountCents > 1000000) {
            return [
                'success' => false,
                'transaction_id' => null,
                'error' => 'Amount exceeds limit',
            ];
        }

        return [
            'success' => true,
            'transaction_id' => 'mock_tx_' . uniqid(),
            'method' => $paymentMethod,
            'amount_cents' => $amountCents,
            'error' => null,
        ];
    }

    /**
     * Validate and apply voucher code.
     * 
     * Checks:
     * - Voucher exists for user
     * - Voucher is not already used
     * - Voucher is not expired
     * - Calculates discount amount
     * 
     * @param \App\Models\User $user
     * @param string $code
     * @param int $subtotalCents
     * @return array{valid: bool, discount_cents: int, event: \App\Models\GamificationEvent|null, message: string|null}
     */
    protected function applyVoucher($user, string $code, int $subtotalCents): array
    {
        // Find voucher by code in user's gamification events
        $event = \App\Models\GamificationEvent::where('user_id', $user->id)
            ->where('used', false)
            ->whereJsonContains('reward->code', $code)
            ->first();

        if (!$event) {
            return [
                'valid' => false,
                'discount_cents' => 0,
                'event' => null,
                'message' => 'Voucher code not found or already used',
            ];
        }

        $reward = $event->reward;

        // Check expiration
        if (isset($reward['expires_at'])) {
            $expiresAt = \Carbon\Carbon::parse($reward['expires_at']);
            if ($expiresAt->isPast()) {
                return [
                    'valid' => false,
                    'discount_cents' => 0,
                    'event' => null,
                    'message' => 'Voucher has expired',
                ];
            }
        }

        // Calculate discount based on reward type
        $discountCents = 0;

        if ($reward['type'] === 'discount') {
            // Percentage discount (value is in basis points: 500 = 5%, 1000 = 10%)
            $discountCents = intval(($subtotalCents * $reward['value']) / 10000);
        } elseif ($reward['type'] === 'free_shipping') {
            // Free shipping is a fixed discount (typically $5-10)
            $discountCents = 1000; // $10 shipping discount
        } else {
            return [
                'valid' => false,
                'discount_cents' => 0,
                'event' => null,
                'message' => 'Invalid voucher type',
            ];
        }

        return [
            'valid' => true,
            'discount_cents' => $discountCents,
            'event' => $event,
            'message' => null,
        ];
    }
}
