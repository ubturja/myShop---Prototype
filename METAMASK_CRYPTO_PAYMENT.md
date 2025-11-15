# MetaMask Crypto Payment Integration

## Overview
Added MetaMask wallet integration to allow users to pay with cryptocurrency (ETH) during checkout. Users can now choose between credit card payment or crypto payment using their MetaMask wallet.

## Features Implemented

### 1. Web3 Service (`frontend/src/services/web3.ts`)
A complete Web3 service that handles all MetaMask interactions:

- **MetaMask Detection**: Check if MetaMask extension is installed
- **Wallet Connection**: Connect user's MetaMask wallet and request account access
- **Account Management**: 
  - Get current connected account
  - Get wallet balance in ETH
  - Listen for account changes
  - Listen for chain/network changes
- **Payment Transactions**: Send ETH payments
- **Utility Functions**:
  - Convert between Wei and ETH
  - Format wallet addresses for display (0x1234...5678)
  - Get network names from chain IDs

### 2. Enhanced Checkout Component (`frontend/src/components/Checkout.tsx`)

#### Payment Method Selection
Two payment options now available:
- **Credit Card**: Traditional payment with card details
- **Cryptocurrency**: Pay with ETH via MetaMask

#### MetaMask Integration Features

##### When MetaMask is NOT Installed:
- Shows warning message with installation instructions
- Provides link to MetaMask download page
- Prevents crypto payment selection

##### When MetaMask is Installed:
- **Connect Wallet Button**: Prompts user to connect MetaMask
- **Wallet Connection Flow**:
  1. User clicks "Connect MetaMask Wallet"
  2. MetaMask popup opens requesting permission
  3. User approves connection
  4. Wallet details displayed (address, balance, network)

##### Connected Wallet Display:
- ✅ Connection status indicator
- 🔗 Wallet address (formatted: 0x1234...5678)
- 💰 Current ETH balance
- 🌐 Connected network name (e.g., "Ethereum Mainnet")
- 🔄 "Switch Wallet" button to change accounts

##### Real-time Updates:
- Automatically updates when user changes accounts in MetaMask
- Updates balance when network changes
- Persists connection across component re-renders

### 3. API Service Updates (`frontend/src/services/api.ts`)

All checkout methods now accept optional crypto payment parameters:
- `checkoutQuickLocal(coordinates, paymentMethod, walletAddress)`
- `checkoutStandard(shippingAddress, paymentMethod, walletAddress)`
- `checkoutGroupBuy(groupBuyId, paymentMethod, walletAddress)`

Parameters:
- `paymentMethod`: 'credit_card' | 'crypto'
- `walletAddress`: Ethereum wallet address (optional, sent only for crypto payments)

## User Flow

### Credit Card Payment (Existing)
1. Select fulfillment method (Quick Local / Standard / Group Buy)
2. Select "Credit Card" payment option
3. Fill in card details (number, expiry, CVC, name)
4. Click "Place Order"

### Crypto Payment (NEW)
1. Select fulfillment method (Quick Local / Standard / Group Buy)
2. Select "Cryptocurrency" payment option
3. If MetaMask not installed:
   - See warning message
   - Click "Install MetaMask" link
   - Install extension and refresh page
4. If MetaMask installed:
   - Click "Connect MetaMask Wallet"
   - Approve connection in MetaMask popup
   - See wallet details (address, balance, network)
5. Click "Place Order"
6. Approve transaction in MetaMask popup
7. Order placed successfully

## Technical Details

### State Management
```typescript
interface CheckoutForm {
  fulfillmentType: FulfillmentType;
  paymentMethod: PaymentMethod; // 'credit_card' | 'crypto'
  
  // Crypto payment fields
  walletAddress?: string;
  walletBalance?: string;
  walletChainId?: string;
}
```

### Event Listeners
The component listens for MetaMask events:
- `accountsChanged`: User switches wallet account
- `chainChanged`: User changes network (e.g., Mainnet → Testnet)

### Validation
- Credit card: Validates all card fields
- Crypto: Validates wallet is connected before allowing checkout

### Backend Integration
The backend already supports `payment_method: 'crypto'` in the checkout endpoint.
Wallet address is sent to backend for transaction recording.

## UI Components

### Payment Method Radio Buttons
- Credit Card with card icon
- Cryptocurrency with coin icon
- Clear descriptions for each option

### MetaMask Not Installed Warning
- Yellow warning box with alert icon
- Clear error message
- "Install MetaMask" button linking to official download page

### Wallet Connection UI
- Purple "Connect MetaMask Wallet" button
- Wallet icon
- Loading state during connection

### Connected Wallet Display
- Green success box with checkmark icon
- Wallet address (shortened format)
- ETH balance
- Network name badge
- "Switch Wallet" button for changing accounts

### Transaction Information
- Blue info box with info icon
- Explains MetaMask approval process
- Mentions ETH price calculation

## Security Considerations

1. **User Consent**: Every transaction requires explicit user approval in MetaMask
2. **No Private Keys**: Private keys never leave MetaMask - transactions signed in browser extension
3. **Network Display**: Shows which network user is connected to (prevents wrong-network transactions)
4. **Balance Check**: Displays current balance so user can verify sufficient funds
5. **Transaction Validation**: Backend should verify transaction on blockchain before confirming order

## Supported Networks

The Web3 service recognizes these networks:
- Ethereum Mainnet (0x1)
- Goerli Testnet (0x5)
- Polygon Mainnet (0x89)
- Mumbai Testnet (0x13881)
- Arbitrum One (0xa4b1)
- Optimism (0xa)

## Testing

### Manual Testing Steps

1. **Without MetaMask**:
   - Go to checkout
   - Select "Cryptocurrency"
   - Verify warning message appears
   - Click "Install MetaMask" link

2. **With MetaMask**:
   - Install MetaMask extension
   - Go to checkout
   - Select "Cryptocurrency"
   - Click "Connect MetaMask Wallet"
   - Approve connection in popup
   - Verify wallet details display correctly
   - Change account in MetaMask → verify address updates
   - Click "Place Order"
   - Approve transaction in MetaMask (testnet recommended)

3. **Edge Cases**:
   - Reject wallet connection → verify error message
   - Reject transaction → verify order not placed
   - Disconnect wallet → verify state updates
   - Switch networks → verify network name updates

## Future Enhancements

1. **Transaction Verification**: Verify blockchain transaction before order confirmation
2. **Gas Estimation**: Show estimated gas fees before transaction
3. **Multiple Cryptocurrencies**: Support other tokens (USDC, DAI, etc.)
4. **Price Conversion**: Display order total in ETH at current market rate
5. **Transaction History**: Show past crypto transactions in user profile
6. **Smart Contract Integration**: Use smart contracts for escrow/automated refunds
7. **Network Switching**: Prompt user to switch to correct network if on wrong one
8. **Balance Validation**: Check if user has sufficient ETH before allowing order

## Code Structure

```
frontend/src/
├── services/
│   ├── web3.ts          # Web3 service for MetaMask interaction
│   └── api.ts           # Updated checkout methods with crypto params
└── components/
    └── Checkout.tsx     # Enhanced checkout with payment method selection
```

## Dependencies

No new dependencies added! The implementation uses:
- MetaMask's injected `window.ethereum` provider
- Native browser APIs
- Existing React state management

## Browser Compatibility

Works in all browsers that support MetaMask:
- Chrome (with MetaMask extension)
- Firefox (with MetaMask extension)
- Brave (with MetaMask or built-in wallet)
- Edge (with MetaMask extension)

## Demo Wallet Setup (For Testing)

1. Install MetaMask extension
2. Create new wallet or import existing
3. Switch to test network (Goerli, Sepolia, etc.)
4. Get test ETH from faucet:
   - Goerli: https://goerlifaucet.com/
   - Sepolia: https://sepoliafaucet.com/
5. Connect wallet to myShop checkout
6. Test order placement

## Backend Requirements

The backend should:
1. Accept `payment_method: 'crypto'` in checkout requests
2. Accept `wallet_address` field for crypto payments
3. Store transaction details in order records
4. (Optional) Verify transaction on blockchain before confirming order
5. (Optional) Generate unique payment address per order for tracking

## Deployment Checklist

- [x] Web3 service created with MetaMask integration
- [x] Checkout component updated with payment method selection
- [x] API service updated to send crypto payment parameters
- [x] UI designed for wallet connection and display
- [x] Event listeners for account/network changes
- [x] Validation for crypto payment requirements
- [x] Error handling for MetaMask not installed
- [x] Documentation created

## Support

For issues or questions:
- MetaMask Documentation: https://docs.metamask.io/
- Web3.js Documentation: https://web3js.readthedocs.io/
- Ethereum Documentation: https://ethereum.org/en/developers/docs/

---

**Status**: ✅ Implemented and Ready for Testing
**Version**: 1.0
**Last Updated**: 2024
