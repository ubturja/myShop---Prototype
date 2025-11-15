import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import authService from '../services/auth';
import api from '../services/api';

export default function Orders() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!authService.isAuthenticated()) {
      navigate('/login');
      return;
    }

    fetchOrders();
  }, [navigate]);

  const fetchOrders = async () => {
    try {
      setLoading(true);
      const data = await api.getOrders();
      setOrders(Array.isArray(data) ? data : []);
    } catch (err: any) {
      console.error('Error fetching orders:', err);
      setError('Failed to load orders');
      setOrders([]);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-neon-cyan font-rajdhani text-xl">Loading orders...</div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <h1 className="text-4xl font-orbitron font-bold text-neon-pink mb-8">My Orders</h1>

      {error && (
        <div className="bg-red-900/30 border-2 border-red-500 text-red-200 px-4 py-3 rounded-sm mb-6">
          {error}
        </div>
      )}

      {orders.length === 0 ? (
        <div className="bg-bg-dark-2 border-2 border-neon-cyan rounded-sm p-12 text-center">
          <div className="text-6xl mb-4">📦</div>
          <h2 className="text-2xl font-orbitron font-bold text-neon-cyan mb-4">No Orders Yet</h2>
          <p className="text-neon-purple font-rajdhani mb-6">
            You haven't placed any orders yet. Start shopping now!
          </p>
          <Link
            to="/products"
            className="cyber-button cyber-button-pink inline-block px-6 py-3"
          >
            Browse Products
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {orders.map((order) => {
            // Parse shipping address from notes if available
            let shippingAddress = null;
            try {
              const notes = JSON.parse(order.notes || '{}');
              shippingAddress = notes.shipping_address;
            } catch (e) {
              // Ignore parse errors
            }

            return (
              <div
                key={order.id}
                className="bg-bg-dark-2 border-2 border-neon-cyan rounded-sm p-6 shadow-neon-cyan hover:border-neon-pink transition-all"
              >
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h3 className="text-xl font-orbitron font-bold text-neon-cyan">
                      Order #{order.id}
                    </h3>
                    <p className="text-sm font-tech text-neon-purple">
                      {new Date(order.created_at).toLocaleDateString()} at{' '}
                      {new Date(order.created_at).toLocaleTimeString()}
                    </p>
                    <p className="text-xs font-tech text-neon-purple mt-1">
                      Fulfillment: {order.fulfillment_type}
                      {order.eta && ` • ETA: ${Math.round(order.eta / 60)} hours`}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className={`inline-block px-3 py-1 text-xs font-tech uppercase tracking-wider border ${
                      order.status === 'COMPLETED' || order.status === 'DELIVERED'
                        ? 'bg-green-500/20 text-green-400 border-green-500'
                        : order.status === 'PROCESSING' || order.status === 'SHIPPED'
                        ? 'bg-blue-500/20 text-blue-400 border-blue-500'
                        : order.status === 'PENDING'
                        ? 'bg-yellow-500/20 text-yellow-400 border-yellow-500'
                        : order.status === 'CANCELLED'
                        ? 'bg-red-500/20 text-red-400 border-red-500'
                        : 'bg-gray-500/20 text-gray-400 border-gray-500'
                    }`}>
                      {order.status === 'PENDING' && '⏳ '}
                      {order.status === 'PROCESSING' && '📦 '}
                      {order.status === 'SHIPPED' && '🚚 '}
                      {(order.status === 'COMPLETED' || order.status === 'DELIVERED') && '✅ '}
                      {order.status === 'CANCELLED' && '❌ '}
                      {order.status}
                    </span>
                    <p className="text-2xl font-orbitron font-bold text-neon-pink mt-2">
                      ${(order.total_cents / 100).toFixed(2)}
                    </p>
                  </div>
                </div>

                {/* Delivery Status Timeline */}
                <div className="mb-4 bg-bg-dark-1 border border-neon-cyan/30 rounded-sm p-4">
                  <h4 className="text-sm font-tech text-neon-purple uppercase mb-3">Delivery Status</h4>
                  <div className="flex items-center justify-between">
                    <div className={`flex-1 text-center ${order.status !== 'CANCELLED' ? 'text-neon-cyan' : 'text-gray-500'}`}>
                      <div className={`w-8 h-8 mx-auto rounded-full border-2 flex items-center justify-center ${
                        order.status !== 'CANCELLED' ? 'bg-neon-cyan/20 border-neon-cyan' : 'bg-gray-500/20 border-gray-500'
                      }`}>
                        ✓
                      </div>
                      <p className="text-xs mt-1">Placed</p>
                    </div>
                    <div className={`flex-1 h-0.5 ${
                      ['PROCESSING', 'SHIPPED', 'COMPLETED', 'DELIVERED'].includes(order.status) 
                        ? 'bg-neon-cyan' 
                        : 'bg-gray-500'
                    }`}></div>
                    <div className={`flex-1 text-center ${
                      ['PROCESSING', 'SHIPPED', 'COMPLETED', 'DELIVERED'].includes(order.status) 
                        ? 'text-neon-cyan' 
                        : 'text-gray-500'
                    }`}>
                      <div className={`w-8 h-8 mx-auto rounded-full border-2 flex items-center justify-center ${
                        ['PROCESSING', 'SHIPPED', 'COMPLETED', 'DELIVERED'].includes(order.status)
                          ? 'bg-neon-cyan/20 border-neon-cyan' 
                          : 'bg-gray-500/20 border-gray-500'
                      }`}>
                        {['PROCESSING', 'SHIPPED', 'COMPLETED', 'DELIVERED'].includes(order.status) ? '✓' : ''}
                      </div>
                      <p className="text-xs mt-1">Processing</p>
                    </div>
                    <div className={`flex-1 h-0.5 ${
                      ['SHIPPED', 'COMPLETED', 'DELIVERED'].includes(order.status) 
                        ? 'bg-neon-cyan' 
                        : 'bg-gray-500'
                    }`}></div>
                    <div className={`flex-1 text-center ${
                      ['SHIPPED', 'COMPLETED', 'DELIVERED'].includes(order.status) 
                        ? 'text-neon-cyan' 
                        : 'text-gray-500'
                    }`}>
                      <div className={`w-8 h-8 mx-auto rounded-full border-2 flex items-center justify-center ${
                        ['SHIPPED', 'COMPLETED', 'DELIVERED'].includes(order.status)
                          ? 'bg-neon-cyan/20 border-neon-cyan' 
                          : 'bg-gray-500/20 border-gray-500'
                      }`}>
                        {['SHIPPED', 'COMPLETED', 'DELIVERED'].includes(order.status) ? '✓' : ''}
                      </div>
                      <p className="text-xs mt-1">Shipped</p>
                    </div>
                    <div className={`flex-1 h-0.5 ${
                      ['COMPLETED', 'DELIVERED'].includes(order.status) 
                        ? 'bg-neon-cyan' 
                        : 'bg-gray-500'
                    }`}></div>
                    <div className={`flex-1 text-center ${
                      ['COMPLETED', 'DELIVERED'].includes(order.status) 
                        ? 'text-green-400' 
                        : 'text-gray-500'
                    }`}>
                      <div className={`w-8 h-8 mx-auto rounded-full border-2 flex items-center justify-center ${
                        ['COMPLETED', 'DELIVERED'].includes(order.status)
                          ? 'bg-green-500/20 border-green-500' 
                          : 'bg-gray-500/20 border-gray-500'
                      }`}>
                        {['COMPLETED', 'DELIVERED'].includes(order.status) ? '✓' : ''}
                      </div>
                      <p className="text-xs mt-1">Delivered</p>
                    </div>
                  </div>
                </div>

                {order.order_items && order.order_items.length > 0 && (
                  <div className="border-t-2 border-neon-cyan/30 pt-4">
                    <h4 className="text-sm font-tech text-neon-purple uppercase mb-3">Order Items</h4>
                    <div className="space-y-2">
                      {order.order_items.map((item: any, index: number) => (
                        <div
                          key={index}
                          className="flex justify-between items-center bg-bg-dark-1 p-3 border border-neon-cyan/30 rounded-sm"
                        >
                          <div className="flex items-center gap-4 flex-1">
                            {item.product?.image_url && (
                              <img
                                src={item.product.image_url}
                                alt={item.product.title}
                                className="w-16 h-16 object-cover rounded border border-neon-cyan/50"
                              />
                            )}
                            <div>
                              <p className="font-rajdhani font-semibold text-neon-cyan">
                                {item.product?.title || 'Product'}
                              </p>
                              <p className="text-sm text-neon-purple">Quantity: {item.quantity}</p>
                            </div>
                          </div>
                          <p className="font-orbitron font-bold text-neon-pink">
                            ${(item.price_cents / 100).toFixed(2)}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {shippingAddress && (
                  <div className="border-t-2 border-neon-cyan/30 mt-4 pt-4">
                    <h4 className="text-sm font-tech text-neon-purple uppercase mb-2">Shipping Address</h4>
                    <p className="text-neon-cyan font-rajdhani text-sm">
                      {shippingAddress.line1 || shippingAddress.street || 'N/A'}
                      {shippingAddress.line2 && `, ${shippingAddress.line2}`}
                      <br />
                      {shippingAddress.city}, {shippingAddress.state} {shippingAddress.postal_code}
                      {shippingAddress.country && `, ${shippingAddress.country}`}
                    </p>
                  </div>
                )}

                {order.seller && (
                  <div className="border-t-2 border-neon-cyan/30 mt-4 pt-4">
                    <h4 className="text-sm font-tech text-neon-purple uppercase mb-2">Seller</h4>
                    <p className="text-neon-cyan font-rajdhani text-sm">
                      {order.seller.store_name || 'Store'}
                      {order.seller.verified && <span className="ml-2 text-green-400">✓ Verified</span>}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
