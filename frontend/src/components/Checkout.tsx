import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { Voucher } from '../services/api';
import web3Service from '../services/web3';

type FulfillmentType = 'quick_local' | 'standard' | 'group_buy';
type PaymentMethod = 'credit_card' | 'crypto';

interface CheckoutForm {
  fulfillmentType: FulfillmentType;
  paymentMethod: PaymentMethod;
  // Quick Local
  latitude?: number;
  longitude?: number;
  // Standard
  shippingAddress?: string;
  shippingCity?: string;
  shippingState?: string;
  shippingZip?: string;
  // Group Buy
  groupBuyId?: number;
  // Credit Card Payment
  cardNumber: string;
  cardExpiry: string;
  cardCvc: string;
  cardName: string;
  // Crypto Payment
  walletAddress?: string;
  walletBalance?: string;
  walletChainId?: string;
  // Voucher
  voucherCode?: string;
}

const Checkout: React.FC = () => {
  const navigate = useNavigate();
  const [form, setForm] = useState<CheckoutForm>({
    fulfillmentType: 'standard',
    paymentMethod: 'credit_card',
    cardNumber: '',
    cardExpiry: '',
    cardCvc: '',
    cardName: '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connectingWallet, setConnectingWallet] = useState(false);
  const [walletConnected, setWalletConnected] = useState(false);
  const [availableVouchers, setAvailableVouchers] = useState<Voucher[]>([]);
  const [showVouchers, setShowVouchers] = useState(false);

  // Check if MetaMask is installed
  const metaMaskCheck = web3Service.checkMetaMask();

  // Load available vouchers on mount
  useEffect(() => {
    const loadVouchers = async () => {
      try {
        const vouchers = await api.getVouchers();
        setAvailableVouchers(vouchers);
      } catch (err) {
        console.error('Failed to load vouchers:', err);
      }
    };
    loadVouchers();
  }, []);

  // Check for existing wallet connection on mount
  useEffect(() => {
    const checkExistingConnection = async () => {
      const account = await web3Service.getCurrentAccount();
      if (account) {
        const balance = await web3Service.getBalance(account);
        // Access chainId using web3Service
        if (typeof window !== 'undefined' && (window as any).ethereum) {
          const chainId = await (window as any).ethereum.request({ method: 'eth_chainId' });
          setForm((prev) => ({
            ...prev,
            walletAddress: account,
            walletBalance: balance,
            walletChainId: chainId,
          }));
        } else {
          setForm((prev) => ({
            ...prev,
            walletAddress: account,
            walletBalance: balance,
          }));
        }
        setWalletConnected(true);
      }
    };
    
    if (metaMaskCheck.installed) {
      checkExistingConnection();
    }
  }, []);

  // Listen for account changes
  useEffect(() => {
    const handleAccountsChanged = (accounts: string[]) => {
      if (accounts.length === 0) {
        setWalletConnected(false);
        setForm((prev) => ({
          ...prev,
          walletAddress: undefined,
          walletBalance: undefined,
          walletChainId: undefined,
        }));
      } else {
        web3Service.getBalance(accounts[0]).then((balance) => {
          setForm((prev) => ({
            ...prev,
            walletAddress: accounts[0],
            walletBalance: balance,
          }));
        });
      }
    };

    const handleChainChanged = (chainId: string) => {
      setForm((prev) => ({
        ...prev,
        walletChainId: chainId,
      }));
      // Reload balance on chain change
      if (form.walletAddress) {
        web3Service.getBalance(form.walletAddress).then((balance) => {
          setForm((prev) => ({
            ...prev,
            walletBalance: balance,
          }));
        });
      }
    };

    if (metaMaskCheck.installed) {
      web3Service.onAccountsChanged(handleAccountsChanged);
      web3Service.onChainChanged(handleChainChanged);
    }

    return () => {
      web3Service.removeAllListeners();
    };
  }, [form.walletAddress]);

  const handleConnectWallet = async () => {
    setConnectingWallet(true);
    setError(null);

    try {
      const connection = await web3Service.connectWallet();
      setForm((prev) => ({
        ...prev,
        walletAddress: connection.address,
        walletBalance: connection.balance,
        walletChainId: connection.chainId,
      }));
      setWalletConnected(true);
    } catch (err: any) {
      setError(err.message || 'Failed to connect wallet');
    } finally {
      setConnectingWallet(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleGetLocation = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setForm((prev) => ({
            ...prev,
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          }));
        },
        (error) => {
          alert('Failed to get location: ' + error.message);
        }
      );
    } else {
      alert('Geolocation is not supported by your browser');
    }
  };

  const validateForm = (): boolean => {
    if (form.fulfillmentType === 'quick_local') {
      if (!form.latitude || !form.longitude) {
        setError('Please provide your location for quick local delivery');
        return false;
      }
    } else if (form.fulfillmentType === 'standard') {
      if (!form.shippingAddress || !form.shippingCity || !form.shippingState || !form.shippingZip) {
        setError('Please fill in all shipping address fields');
        return false;
      }
    } else if (form.fulfillmentType === 'group_buy') {
      if (!form.groupBuyId) {
        setError('Please select a group buy');
        return false;
      }
    }

    // Validate payment method
    if (form.paymentMethod === 'credit_card') {
      if (!form.cardNumber || !form.cardExpiry || !form.cardCvc || !form.cardName) {
        setError('Please fill in all payment details');
        return false;
      }
    } else if (form.paymentMethod === 'crypto') {
      if (!walletConnected || !form.walletAddress) {
        setError('Please connect your MetaMask wallet to pay with crypto');
        return false;
      }
    }

    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!validateForm()) {
      return;
    }

    try {
      setLoading(true);

      let order;
      if (form.fulfillmentType === 'quick_local') {
        order = await api.checkoutQuickLocal(
          {
            latitude: form.latitude || 37.7749,
            longitude: form.longitude || -122.4194,
          },
          form.paymentMethod,
          form.walletAddress,
          form.voucherCode
        );
      } else if (form.fulfillmentType === 'standard') {
        order = await api.checkoutStandard(
          {
            street: form.shippingAddress || '123 Main St',
            city: form.shippingCity || 'San Francisco',
            state: form.shippingState || 'CA',
            postal_code: form.shippingZip || '94102',
            country: 'US',
          },
          form.paymentMethod,
          form.walletAddress,
          form.voucherCode
        );
      } else {
        order = await api.checkoutGroupBuy(
          form.groupBuyId!,
          form.paymentMethod,
          form.walletAddress,
          form.voucherCode
        );
      }

      // order is an array of orders
      const orderId = Array.isArray(order) && order.length > 0 ? order[0].id : 'N/A';
      alert('Order placed successfully! Order ID: ' + orderId);
      navigate('/orders');
    } catch (err: any) {
      console.error('Checkout error:', err);
      console.error('Error response:', err.response?.data);
      setError(err.response?.data?.message || err.response?.data?.error || 'Failed to place order');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <h1 className="text-3xl font-bold text-gray-900 mb-8">Checkout</h1>

      {error && (
        <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-6">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-8">
        {/* Fulfillment Type */}
        <div className="bg-white rounded-lg shadow-md p-6">
          <h2 className="text-xl font-bold text-gray-900 mb-4">Fulfillment Method</h2>

          <div className="space-y-3">
            <label className="flex items-center p-4 border rounded-lg cursor-pointer hover:bg-gray-50">
              <input
                type="radio"
                name="fulfillmentType"
                value="quick_local"
                checked={form.fulfillmentType === 'quick_local'}
                onChange={handleInputChange}
                className="mr-3"
                data-testid="fulfillment-quick-local"
              />
              <div>
                <p className="font-semibold text-gray-900">Quick Local Delivery</p>
                <p className="text-sm text-gray-600">Get items from nearest store within hours</p>
              </div>
            </label>

            <label className="flex items-center p-4 border rounded-lg cursor-pointer hover:bg-gray-50">
              <input
                type="radio"
                name="fulfillmentType"
                value="standard"
                checked={form.fulfillmentType === 'standard'}
                onChange={handleInputChange}
                className="mr-3"
                data-testid="fulfillment-standard"
              />
              <div>
                <p className="font-semibold text-gray-900">Standard Shipping</p>
                <p className="text-sm text-gray-600">Delivered to your address in 3-5 days</p>
              </div>
            </label>

            <label className="flex items-center p-4 border rounded-lg cursor-pointer hover:bg-gray-50">
              <input
                type="radio"
                name="fulfillmentType"
                value="group_buy"
                checked={form.fulfillmentType === 'group_buy'}
                onChange={handleInputChange}
                className="mr-3"
                data-testid="fulfillment-group-buy"
              />
              <div>
                <p className="font-semibold text-gray-900">Group Buy</p>
                <p className="text-sm text-gray-600">Save money by buying with others</p>
              </div>
            </label>
          </div>
        </div>

        {/* Quick Local - Location */}
        {form.fulfillmentType === 'quick_local' && (
          <div className="bg-white rounded-lg shadow-md p-6">
            <h2 className="text-xl font-bold text-gray-900 mb-4">Your Location</h2>

            <div className="space-y-4">
              <button
                type="button"
                onClick={handleGetLocation}
                className="w-full bg-blue-600 text-white px-4 py-3 rounded-md font-semibold hover:bg-blue-700 transition-colors"
                data-testid="get-location-button"
              >
                Get Current Location
              </button>

              {form.latitude && form.longitude && (
                <div className="bg-green-50 border border-green-200 rounded-md p-4">
                  <p className="text-sm text-green-800">
                    Location: {form.latitude.toFixed(6)}, {form.longitude.toFixed(6)}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Latitude
                  </label>
                  <input
                    type="number"
                    name="latitude"
                    step="any"
                    value={form.latitude || ''}
                    onChange={handleInputChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md"
                    placeholder="37.7749"
                    data-testid="latitude-input"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Longitude
                  </label>
                  <input
                    type="number"
                    name="longitude"
                    step="any"
                    value={form.longitude || ''}
                    onChange={handleInputChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md"
                    placeholder="-122.4194"
                    data-testid="longitude-input"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Standard - Shipping Address */}
        {form.fulfillmentType === 'standard' && (
          <div className="bg-white rounded-lg shadow-md p-6">
            <h2 className="text-xl font-bold text-gray-900 mb-4">Shipping Address</h2>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Street Address *
                </label>
                <input
                  type="text"
                  name="shippingAddress"
                  value={form.shippingAddress || ''}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md"
                  placeholder="123 Main St"
                  data-testid="shipping-address-input"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    City *
                  </label>
                  <input
                    type="text"
                    name="shippingCity"
                    value={form.shippingCity || ''}
                    onChange={handleInputChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md"
                    placeholder="San Francisco"
                    data-testid="shipping-city-input"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    State *
                  </label>
                  <input
                    type="text"
                    name="shippingState"
                    value={form.shippingState || ''}
                    onChange={handleInputChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md"
                    placeholder="CA"
                    data-testid="shipping-state-input"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  ZIP Code *
                </label>
                <input
                  type="text"
                  name="shippingZip"
                  value={form.shippingZip || ''}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md"
                  placeholder="94102"
                  data-testid="shipping-zip-input"
                />
              </div>
            </div>
          </div>
        )}

        {/* Group Buy - Selection */}
        {form.fulfillmentType === 'group_buy' && (
          <div className="bg-white rounded-lg shadow-md p-6">
            <h2 className="text-xl font-bold text-gray-900 mb-4">Group Buy Selection</h2>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Group Buy ID *
              </label>
              <input
                type="number"
                name="groupBuyId"
                value={form.groupBuyId || ''}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
                placeholder="Enter group buy ID"
                data-testid="group-buy-id-input"
              />
              <p className="text-sm text-gray-500 mt-2">
                Browse active group buys to find the ID
              </p>
            </div>
          </div>
        )}

        {/* Payment Information */}
        <div className="bg-white rounded-lg shadow-md p-6">
          <h2 className="text-xl font-bold text-gray-900 mb-4">Payment Method</h2>

          {/* Payment Method Selection */}
          <div className="space-y-3 mb-6">
            <label className="flex items-center p-4 border rounded-lg cursor-pointer hover:bg-gray-50">
              <input
                type="radio"
                name="paymentMethod"
                value="credit_card"
                checked={form.paymentMethod === 'credit_card'}
                onChange={handleInputChange}
                className="mr-3"
                data-testid="payment-credit-card"
              />
              <div className="flex items-center">
                <svg className="w-6 h-6 mr-3 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                </svg>
                <div>
                  <p className="font-semibold text-gray-900">Credit Card</p>
                  <p className="text-sm text-gray-600">Pay with your credit/debit card</p>
                </div>
              </div>
            </label>

            <label className="flex items-center p-4 border rounded-lg cursor-pointer hover:bg-gray-50">
              <input
                type="radio"
                name="paymentMethod"
                value="crypto"
                checked={form.paymentMethod === 'crypto'}
                onChange={handleInputChange}
                className="mr-3"
                data-testid="payment-crypto"
              />
              <div className="flex items-center">
                <svg className="w-6 h-6 mr-3 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <div>
                  <p className="font-semibold text-gray-900">Cryptocurrency</p>
                  <p className="text-sm text-gray-600">Pay with ETH via MetaMask wallet</p>
                </div>
              </div>
            </label>
          </div>

          {/* Credit Card Fields */}
          {form.paymentMethod === 'credit_card' && (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Cardholder Name *
                </label>
                <input
                  type="text"
                  name="cardName"
                  value={form.cardName}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md"
                  placeholder="John Doe"
                  data-testid="card-name-input"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Card Number *
                </label>
                <input
                  type="text"
                  name="cardNumber"
                  value={form.cardNumber}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md"
                  placeholder="4242 4242 4242 4242"
                  maxLength={19}
                  data-testid="card-number-input"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Expiry Date *
                  </label>
                  <input
                    type="text"
                    name="cardExpiry"
                    value={form.cardExpiry}
                    onChange={handleInputChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md"
                    placeholder="MM/YY"
                    maxLength={5}
                    data-testid="card-expiry-input"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    CVC *
                  </label>
                  <input
                    type="text"
                    name="cardCvc"
                    value={form.cardCvc}
                    onChange={handleInputChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md"
                    placeholder="123"
                    maxLength={4}
                    data-testid="card-cvc-input"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Crypto Payment - MetaMask */}
          {form.paymentMethod === 'crypto' && (
            <div className="space-y-4">
              {!metaMaskCheck.installed ? (
                <div className="bg-yellow-50 border border-yellow-200 rounded-md p-4">
                  <div className="flex items-start">
                    <svg className="w-5 h-5 text-yellow-600 mt-0.5 mr-3" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                    </svg>
                    <div>
                      <p className="font-semibold text-yellow-800">MetaMask Not Installed</p>
                      <p className="text-sm text-yellow-700 mt-1">
                        {metaMaskCheck.message}
                      </p>
                      <a
                        href="https://metamask.io/download/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-block mt-3 px-4 py-2 bg-yellow-600 text-white rounded-md text-sm font-semibold hover:bg-yellow-700 transition-colors"
                      >
                        Install MetaMask
                      </a>
                    </div>
                  </div>
                </div>
              ) : !walletConnected ? (
                <div className="text-center py-6">
                  <div className="mb-4">
                    <svg className="w-16 h-16 mx-auto text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
                    </svg>
                  </div>
                  <p className="text-gray-600 mb-4">Connect your MetaMask wallet to continue</p>
                  <button
                    type="button"
                    onClick={handleConnectWallet}
                    disabled={connectingWallet}
                    className="px-6 py-3 bg-purple-600 text-white rounded-md font-semibold hover:bg-purple-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
                    data-testid="connect-wallet-button"
                  >
                    {connectingWallet ? 'Connecting...' : 'Connect MetaMask Wallet'}
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="bg-green-50 border border-green-200 rounded-md p-4">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center">
                        <svg className="w-5 h-5 text-green-600 mr-2" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                        </svg>
                        <span className="font-semibold text-green-800">Wallet Connected</span>
                      </div>
                      <span className="text-xs text-green-600">
                        {form.walletChainId && web3Service.getNetworkName(form.walletChainId)}
                      </span>
                    </div>
                    <div className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span className="text-green-700">Address:</span>
                        <span className="font-mono text-green-900">
                          {form.walletAddress && web3Service.formatAddress(form.walletAddress)}
                        </span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-green-700">Balance:</span>
                        <span className="font-semibold text-green-900">
                          {form.walletBalance} ETH
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="bg-blue-50 border border-blue-200 rounded-md p-4">
                    <div className="flex items-start">
                      <svg className="w-5 h-5 text-blue-600 mt-0.5 mr-3" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                      </svg>
                      <div className="text-sm">
                        <p className="font-semibold text-blue-800">Payment Information</p>
                        <p className="text-blue-700 mt-1">
                          You will be prompted to approve the transaction in MetaMask when you place your order. The exact amount will be calculated based on current ETH prices.
                        </p>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleConnectWallet}
                    className="w-full px-4 py-2 border border-purple-300 text-purple-700 rounded-md text-sm font-semibold hover:bg-purple-50 transition-colors"
                  >
                    Switch Wallet
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Voucher/Discount Section */}
        <div className="bg-white p-6 rounded-lg shadow-md border border-gray-200">
          <h2 className="text-xl font-bold text-gray-900 mb-4">💰 Discount Voucher</h2>
          
          <div className="space-y-4">
            {/* Voucher Code Input */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Enter Voucher Code
              </label>
              <input
                type="text"
                value={form.voucherCode || ''}
                onChange={(e) => setForm({ ...form, voucherCode: e.target.value.toUpperCase() })}
                placeholder="SPIN5_ABC12345"
                className="w-full px-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>

            {/* Available Vouchers */}
            {availableVouchers.length > 0 && (
              <div>
                <button
                  type="button"
                  onClick={() => setShowVouchers(!showVouchers)}
                  className="text-sm text-blue-600 hover:text-blue-800 font-medium flex items-center gap-2"
                >
                  <span>🎁 You have {availableVouchers.length} available voucher{availableVouchers.length > 1 ? 's' : ''}</span>
                  <svg 
                    className={`w-4 h-4 transform transition-transform ${showVouchers ? 'rotate-180' : ''}`} 
                    fill="none" 
                    stroke="currentColor" 
                    viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>

                {showVouchers && (
                  <div className="mt-3 space-y-2">
                    {availableVouchers.map((voucher) => (
                      <div
                        key={voucher.id}
                        onClick={() => {
                          setForm({ ...form, voucherCode: voucher.code });
                          setShowVouchers(false);
                        }}
                        className="p-3 border border-gray-200 rounded-md hover:border-blue-500 hover:bg-blue-50 cursor-pointer transition-all"
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="font-semibold text-gray-900">{voucher.label}</div>
                            <div className="text-sm text-gray-600 font-mono">{voucher.code}</div>
                            <div className="text-xs text-gray-500 mt-1">
                              Expires: {new Date(voucher.expires_at).toLocaleDateString()}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-lg font-bold text-green-600">
                              {voucher.type === 'discount' ? `${voucher.value / 100}% OFF` : 'FREE SHIP'}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {availableVouchers.length === 0 && (
              <div className="text-sm text-gray-500 italic">
                No vouchers available. Spin the wheel to win discounts! 🎡
              </div>
            )}
          </div>
        </div>

        {/* Submit Button */}
        <div className="flex gap-4">
          <button
            type="button"
            onClick={() => navigate('/cart')}
            className="flex-1 bg-gray-200 text-gray-800 px-6 py-3 rounded-md font-semibold hover:bg-gray-300 transition-colors"
          >
            Back to Cart
          </button>
          <button
            type="submit"
            disabled={loading}
            className="flex-1 bg-blue-600 text-white px-6 py-3 rounded-md font-semibold hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
            data-testid="place-order-button"
          >
            {loading ? 'Processing...' : 'Place Order'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default Checkout;
