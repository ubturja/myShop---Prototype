<?php

namespace App\Http\Controllers;

use App\Models\Seller;
use App\Models\User;
use App\Models\Product;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Validator;

/**
 * Seller Controller
 * 
 * Handles seller account management and conversions:
 * - Convert existing user to seller
 * - Update seller profile
 * - Get seller statistics
 * - Get seller products
 * - Get seller orders
 */
class SellerController extends Controller
{
    /**
     * Convert existing user (CUSTOMER) to seller.
     * Allows any authenticated user to become a seller.
     * 
     * POST /api/seller/become
     */
    public function becomeSeller(Request $request)
    {
        $user = Auth::user();

        // Check if user is already a seller
        if ($user->role === 'SELLER') {
            return response()->json([
                'message' => 'You are already a seller',
                'seller' => $user->seller,
            ], 400);
        }

        // Validate seller information
        $validator = Validator::make($request->all(), [
            'store_name' => 'required|string|max:255',
            'description' => 'nullable|string|max:1000',
            'business_email' => 'nullable|email|max:255',
            'business_phone' => 'nullable|string|max:20',
            'business_address' => 'nullable|string|max:500',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'errors' => $validator->errors(),
            ], 422);
        }

        // Update user role to SELLER
        $user->role = 'SELLER';
        $user->save();

        // Create seller profile
        $businessInfo = [
            'email' => $request->business_email,
            'phone' => $request->business_phone,
            'address' => $request->business_address,
        ];

        $seller = Seller::create([
            'user_id' => $user->id,
            'store_name' => $request->store_name,
            'description' => $request->description ?? '',
            'verified' => false,
            'rating' => 0.0,
            'business_info' => array_filter($businessInfo), // Remove null values
        ]);

        return response()->json([
            'message' => 'Successfully registered as seller',
            'user' => $user->fresh(['seller']),
            'seller' => $seller,
        ], 201);
    }

    /**
     * Get current seller profile.
     * 
     * GET /api/seller/profile
     */
    public function getProfile()
    {
        $user = Auth::user();

        if ($user->role !== 'SELLER' || !$user->seller) {
            return response()->json([
                'error' => 'Not a seller account',
            ], 403);
        }

        return response()->json([
            'seller' => $user->seller->load('user'),
        ]);
    }

    /**
     * Update seller profile.
     * 
     * PUT /api/seller/profile
     */
    public function updateProfile(Request $request)
    {
        $user = Auth::user();

        if ($user->role !== 'SELLER' || !$user->seller) {
            return response()->json([
                'error' => 'Not a seller account',
            ], 403);
        }

        $validator = Validator::make($request->all(), [
            'store_name' => 'sometimes|string|max:255',
            'description' => 'nullable|string|max:1000',
            'logo_url' => 'nullable|url|max:500',
            'business_email' => 'nullable|email|max:255',
            'business_phone' => 'nullable|string|max:20',
            'business_address' => 'nullable|string|max:500',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'errors' => $validator->errors(),
            ], 422);
        }

        $seller = $user->seller;

        // Update basic fields
        if ($request->has('store_name')) {
            $seller->store_name = $request->store_name;
        }
        if ($request->has('description')) {
            $seller->description = $request->description;
        }
        if ($request->has('logo_url')) {
            $seller->logo_url = $request->logo_url;
        }

        // Update business info
        if ($request->hasAny(['business_email', 'business_phone', 'business_address'])) {
            $businessInfo = $seller->business_info ?? [];
            
            if ($request->has('business_email')) {
                $businessInfo['email'] = $request->business_email;
            }
            if ($request->has('business_phone')) {
                $businessInfo['phone'] = $request->business_phone;
            }
            if ($request->has('business_address')) {
                $businessInfo['address'] = $request->business_address;
            }

            $seller->business_info = array_filter($businessInfo);
        }

        $seller->save();

        return response()->json([
            'message' => 'Profile updated successfully',
            'seller' => $seller->fresh(),
        ]);
    }

    /**
     * Get seller statistics/dashboard data.
     * 
     * GET /api/seller/stats
     */
    public function getStats()
    {
        $user = Auth::user();

        if ($user->role !== 'SELLER' || !$user->seller) {
            return response()->json([
                'error' => 'Not a seller account',
            ], 403);
        }

        $seller = $user->seller;

        // Get statistics
        $totalProducts = $seller->products()->count();
        $activeProducts = $seller->products()->where('status', 'ACTIVE')->count();
        $totalOrders = $seller->orders()->count();
        $pendingOrders = $seller->orders()->where('status', 'PENDING')->count();
        $completedOrders = $seller->orders()->where('status', 'DELIVERED')->count();

        // Calculate total revenue (in cents)
        $totalRevenue = $seller->orders()
            ->whereIn('status', ['PROCESSING', 'SHIPPED', 'DELIVERED'])
            ->sum('total_cents');

        // Get recent products
        $recentProducts = $seller->products()
            ->orderBy('created_at', 'desc')
            ->limit(5)
            ->get();

        // Get recent orders
        $recentOrders = $seller->orders()
            ->with(['orderItems.product', 'user'])
            ->orderBy('created_at', 'desc')
            ->limit(10)
            ->get();

        return response()->json([
            'stats' => [
                'total_products' => $totalProducts,
                'active_products' => $activeProducts,
                'total_orders' => $totalOrders,
                'pending_orders' => $pendingOrders,
                'completed_orders' => $completedOrders,
                'total_revenue_cents' => $totalRevenue,
                'total_revenue' => $totalRevenue / 100, // In dollars
                'seller_rating' => $seller->rating,
                'verified' => $seller->verified,
            ],
            'recent_products' => $recentProducts,
            'recent_orders' => $recentOrders,
        ]);
    }

    /**
     * Get all seller's products with filters.
     * 
     * GET /api/seller/products
     */
    public function getProducts(Request $request)
    {
        $user = Auth::user();

        if ($user->role !== 'SELLER' || !$user->seller) {
            return response()->json([
                'error' => 'Not a seller account',
            ], 403);
        }

        $query = $user->seller->products();

        // Filter by status
        if ($request->has('status')) {
            $query->where('status', $request->status);
        }

        // Search by title
        if ($request->has('search')) {
            $query->where('title', 'LIKE', '%' . $request->search . '%');
        }

        // Sort
        $sortBy = $request->get('sort_by', 'created_at');
        $sortOrder = $request->get('sort_order', 'desc');
        $query->orderBy($sortBy, $sortOrder);

        // Paginate
        $perPage = $request->get('per_page', 20);
        $products = $query->paginate($perPage);

        return response()->json($products);
    }

    /**
     * Get all seller's orders with filters.
     * 
     * GET /api/seller/orders
     */
    public function getOrders(Request $request)
    {
        $user = Auth::user();

        if ($user->role !== 'SELLER' || !$user->seller) {
            return response()->json([
                'error' => 'Not a seller account',
            ], 403);
        }

        $query = $user->seller->orders()->with(['orderItems.product', 'user']);

        // Filter by status
        if ($request->has('status')) {
            $query->where('status', $request->status);
        }

        // Date range filter
        if ($request->has('from_date')) {
            $query->whereDate('created_at', '>=', $request->from_date);
        }
        if ($request->has('to_date')) {
            $query->whereDate('created_at', '<=', $request->to_date);
        }

        // Sort
        $sortBy = $request->get('sort_by', 'created_at');
        $sortOrder = $request->get('sort_order', 'desc');
        $query->orderBy($sortBy, $sortOrder);

        // Paginate
        $perPage = $request->get('per_page', 20);
        $orders = $query->paginate($perPage);

        return response()->json($orders);
    }

    /**
     * Update order status (seller can update their own orders).
     * 
     * PUT /api/seller/orders/{id}/status
     */
    public function updateOrderStatus(Request $request, $id)
    {
        $user = Auth::user();

        if ($user->role !== 'SELLER' || !$user->seller) {
            return response()->json([
                'error' => 'Not a seller account',
            ], 403);
        }

        $validator = Validator::make($request->all(), [
            'status' => 'required|in:PENDING,PROCESSING,SHIPPED,DELIVERED,CANCELLED',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'errors' => $validator->errors(),
            ], 422);
        }

        // Find order and verify it belongs to this seller
        $order = $user->seller->orders()->find($id);

        if (!$order) {
            return response()->json([
                'error' => 'Order not found or does not belong to you',
            ], 404);
        }

        $order->status = $request->status;
        $order->save();

        return response()->json([
            'message' => 'Order status updated successfully',
            'order' => $order->fresh(['orderItems.product', 'user']),
        ]);
    }
}
