import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import authService from '../services/auth';
import api, { Product } from '../services/api';

type TabType = 'dashboard' | 'products' | 'orders' | 'profile';

export default function SellerDashboard() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<TabType>('dashboard');
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<any>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [productForm, setProductForm] = useState({
    title: '',
    description: '',
    price_cents: '',
    category: '',
    sku: '',
    image_url: '',
    tags: '',
    is_quick_item: false,
    stock_quantity: '',
  });

  useEffect(() => {
    if (!authService.isAuthenticated() || !authService.hasRole('SELLER')) {
      navigate('/login/seller');
      return;
    }
    loadDashboardData();
  }, [navigate]);

  const loadDashboardData = async () => {
    try {
      setLoading(true);
      const data = await api.getSellerStats();
      setStats(data.stats);
      setProducts(data.recent_products);
      setOrders(data.recent_orders);
    } catch (error) {
      console.error('Failed to load dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadAllProducts = async () => {
    try {
      const response = await api.getSellerProducts({ per_page: 100 });
      setProducts(response.data);
    } catch (error) {
      console.error('Failed to load products:', error);
    }
  };

  const loadAllOrders = async () => {
    try {
      const response = await api.getSellerOrders({ per_page: 100 });
      setOrders(response.data);
    } catch (error) {
      console.error('Failed to load orders:', error);
    }
  };

  const handleTabChange = async (tab: TabType) => {
    setActiveTab(tab);
    if (tab === 'products' && products.length <= 5) {
      await loadAllProducts();
    } else if (tab === 'orders' && orders.length <= 10) {
      await loadAllOrders();
    }
  };

  const handleProductFormChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    setProductForm({
      ...productForm,
      [name]: type === 'checkbox' ? (e.target as HTMLInputElement).checked : value,
    });
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const data = {
        title: productForm.title,
        description: productForm.description,
        price_cents: parseInt(productForm.price_cents),
        category: productForm.category,
        sku: productForm.sku || undefined,
        image_url: productForm.image_url || undefined,
        tags: productForm.tags ? productForm.tags.split(',').map(t => t.trim()) : [],
        is_quick_item: productForm.is_quick_item,
        stock_quantity: productForm.stock_quantity ? parseInt(productForm.stock_quantity) : undefined,
      };

      if (editingProduct) {
        await api.updateProduct(editingProduct.id, data);
        alert('Product updated successfully!');
      } else {
        await api.createProduct(data);
        alert('Product created successfully!');
      }

      // Reset form
      setProductForm({
        title: '',
        description: '',
        price_cents: '',
        category: '',
        sku: '',
        image_url: '',
        tags: '',
        is_quick_item: false,
        stock_quantity: '',
      });
      setShowAddProduct(false);
      setEditingProduct(null);
      await loadAllProducts();
    } catch (error: any) {
      console.error('Failed to save product:', error);
      
      // Display validation errors if available
      if (error.response?.data?.errors) {
        const errors = error.response.data.errors;
        const errorMessages = Object.keys(errors)
          .map(key => `${key}: ${errors[key].join(', ')}`)
          .join('\n');
        alert(`Validation errors:\n\n${errorMessages}`);
      } else {
        alert(error.response?.data?.message || error.message || 'Failed to save product');
      }
    }
  };

  const handleEditProduct = (product: Product) => {
    setEditingProduct(product);
    setProductForm({
      title: product.title,
      description: product.description,
      price_cents: product.price_cents.toString(),
      category: product.category,
      sku: product.sku || '',
      image_url: product.image_url || '',
      tags: product.tags?.join(', ') || '',
      is_quick_item: product.is_quick_item,
      stock_quantity: '',
    });
    setShowAddProduct(true);
  };

  const handleDeleteProduct = async (productId: number) => {
    if (!confirm('Are you sure you want to delete this product?')) return;
    
    try {
      await api.deleteProduct(productId);
      alert('Product deleted successfully!');
      await loadAllProducts();
    } catch (error: any) {
      console.error('Failed to delete product:', error);
      alert(error.response?.data?.message || 'Failed to delete product');
    }
  };

  const handleUpdateOrderStatus = async (orderId: number, status: any) => {
    try {
      await api.updateOrderStatus(orderId, status);
      alert('Order status updated successfully!');
      await loadAllOrders();
    } catch (error: any) {
      console.error('Failed to update order status:', error);
      alert(error.response?.data?.message || 'Failed to update order status');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Seller Dashboard</h1>
          <p className="text-gray-600 mt-2">Manage your products and orders</p>
        </div>

        {/* Tabs */}
        <div className="bg-white rounded-lg shadow-md mb-6">
          <div className="border-b border-gray-200">
            <nav className="flex -mb-px">
              <button
                onClick={() => handleTabChange('dashboard')}
                className={`px-6 py-4 text-sm font-medium border-b-2 ${
                  activeTab === 'dashboard'
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                📊 Dashboard
              </button>
              <button
                onClick={() => handleTabChange('products')}
                className={`px-6 py-4 text-sm font-medium border-b-2 ${
                  activeTab === 'products'
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                📦 Products
              </button>
              <button
                onClick={() => handleTabChange('orders')}
                className={`px-6 py-4 text-sm font-medium border-b-2 ${
                  activeTab === 'orders'
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                🛍️ Orders
              </button>
              <button
                onClick={() => handleTabChange('profile')}
                className={`px-6 py-4 text-sm font-medium border-b-2 ${
                  activeTab === 'profile'
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                ⚙️ Profile
              </button>
            </nav>
          </div>

          {/* Dashboard Tab */}
          {activeTab === 'dashboard' && stats && (
            <div className="p-6">
              {/* Stats Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                  <div className="text-sm text-blue-600 font-medium">Total Products</div>
                  <div className="text-3xl font-bold text-blue-900 mt-2">{stats.total_products}</div>
                  <div className="text-xs text-blue-600 mt-1">{stats.active_products} active</div>
                </div>
                <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                  <div className="text-sm text-green-600 font-medium">Total Orders</div>
                  <div className="text-3xl font-bold text-green-900 mt-2">{stats.total_orders}</div>
                  <div className="text-xs text-green-600 mt-1">{stats.pending_orders} pending</div>
                </div>
                <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
                  <div className="text-sm text-purple-600 font-medium">Total Revenue</div>
                  <div className="text-3xl font-bold text-purple-900 mt-2">${stats.total_revenue.toFixed(2)}</div>
                  <div className="text-xs text-purple-600 mt-1">{stats.completed_orders} completed</div>
                </div>
                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                  <div className="text-sm text-yellow-600 font-medium">Seller Rating</div>
                  <div className="text-3xl font-bold text-yellow-900 mt-2">
                    {Number(stats.seller_rating).toFixed(1)} ⭐
                  </div>
                  <div className="text-xs text-yellow-600 mt-1">
                    {stats.verified ? '✓ Verified' : 'Pending verification'}
                  </div>
                </div>
              </div>

              {/* Recent Activity */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">Recent Products</h3>
                  {products.slice(0, 5).map(product => (
                    <div key={product.id} className="border-b border-gray-200 py-3 last:border-0">
                      <div className="flex justify-between">
                        <span className="font-medium text-gray-900">{product.title}</span>
                        <span className="text-gray-600">${(product.price_cents / 100).toFixed(2)}</span>
                      </div>
                      <div className="text-sm text-gray-500 mt-1">{product.category}</div>
                    </div>
                  ))}
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">Recent Orders</h3>
                  {orders.slice(0, 5).map(order => (
                    <div key={order.id} className="border-b border-gray-200 py-3 last:border-0">
                      <div className="flex justify-between">
                        <span className="font-medium text-gray-900">Order #{order.id}</span>
                        <span className="text-sm px-2 py-1 rounded bg-blue-100 text-blue-800">
                          {order.status}
                        </span>
                      </div>
                      <div className="text-sm text-gray-500 mt-1">
                        ${(order.total_cents / 100).toFixed(2)} • {new Date(order.created_at).toLocaleDateString()}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Products Tab */}
          {activeTab === 'products' && (
            <div className="p-6">
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-xl font-semibold text-gray-900">Your Products</h2>
                <button
                  onClick={() => {
                    setShowAddProduct(true);
                    setEditingProduct(null);
                    setProductForm({
                      title: '',
                      description: '',
                      price_cents: '',
                      category: '',
                      sku: '',
                      image_url: '',
                      tags: '',
                      is_quick_item: false,
                      stock_quantity: '',
                    });
                  }}
                  className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 font-semibold"
                >
                  + Add Product
                </button>
              </div>

              {/* Add/Edit Product Form */}
              {showAddProduct && (
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-6 mb-6">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">
                    {editingProduct ? 'Edit Product' : 'Add New Product'}
                  </h3>
                  <form onSubmit={handleAddProduct} className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Title *
                        </label>
                        <input
                          type="text"
                          name="title"
                          value={productForm.title}
                          onChange={handleProductFormChange}
                          required
                          className="w-full px-3 py-2 border border-gray-300 rounded-md"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Price (cents) *
                        </label>
                        <input
                          type="number"
                          name="price_cents"
                          value={productForm.price_cents}
                          onChange={handleProductFormChange}
                          required
                          className="w-full px-3 py-2 border border-gray-300 rounded-md"
                          placeholder="9999 = $99.99"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Description *
                      </label>
                      <textarea
                        name="description"
                        value={productForm.description}
                        onChange={handleProductFormChange}
                        required
                        rows={3}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md"
                      />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Category *
                        </label>
                        <select
                          name="category"
                          value={productForm.category}
                          onChange={handleProductFormChange}
                          required
                          className="w-full px-3 py-2 border border-gray-300 rounded-md"
                        >
                          <option value="">Select category</option>
                          <option value="electronics">Electronics</option>
                          <option value="clothing">Clothing</option>
                          <option value="home">Home & Garden</option>
                          <option value="books">Books</option>
                          <option value="toys">Toys & Games</option>
                          <option value="sports">Sports & Outdoors</option>
                          <option value="beauty">Beauty & Personal Care</option>
                          <option value="food">Food & Groceries</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          SKU
                        </label>
                        <input
                          type="text"
                          name="sku"
                          value={productForm.sku}
                          onChange={handleProductFormChange}
                          className="w-full px-3 py-2 border border-gray-300 rounded-md"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Image URL
                        </label>
                        <input
                          type="url"
                          name="image_url"
                          value={productForm.image_url}
                          onChange={handleProductFormChange}
                          className="w-full px-3 py-2 border border-gray-300 rounded-md"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Stock Quantity
                        </label>
                        <input
                          type="number"
                          name="stock_quantity"
                          value={productForm.stock_quantity}
                          onChange={handleProductFormChange}
                          className="w-full px-3 py-2 border border-gray-300 rounded-md"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Tags (comma-separated)
                      </label>
                      <input
                        type="text"
                        name="tags"
                        value={productForm.tags}
                        onChange={handleProductFormChange}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md"
                        placeholder="new, featured, sale"
                      />
                    </div>
                    <div className="flex items-center">
                      <input
                        type="checkbox"
                        id="is_quick_item"
                        name="is_quick_item"
                        checked={productForm.is_quick_item}
                        onChange={handleProductFormChange}
                        className="mr-2"
                      />
                      <label htmlFor="is_quick_item" className="text-sm font-medium text-gray-700">
                        Available for Quick Local Delivery
                      </label>
                    </div>
                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setShowAddProduct(false);
                          setEditingProduct(null);
                        }}
                        className="px-4 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
                      >
                        {editingProduct ? 'Update Product' : 'Add Product'}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* Products List */}
              <div className="space-y-4">
                {products.map(product => (
                  <div key={product.id} className="border border-gray-200 rounded-lg p-4 hover:border-blue-300 transition">
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-3">
                          {product.image_url && (
                            <img
                              src={product.image_url}
                              alt={product.title}
                              className="w-16 h-16 object-cover rounded"
                            />
                          )}
                          <div>
                            <h4 className="font-semibold text-gray-900">{product.title}</h4>
                            <p className="text-sm text-gray-600 mt-1">{product.description.substring(0, 100)}...</p>
                            <div className="flex items-center gap-3 mt-2 text-sm">
                              <span className="text-gray-700 font-medium">${(product.price_cents / 100).toFixed(2)}</span>
                              <span className="text-gray-500">•</span>
                              <span className="text-gray-500">{product.category}</span>
                              <span className="text-gray-500">•</span>
                              <span className={`px-2 py-1 rounded text-xs ${
                                product.status === 'ACTIVE' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'
                              }`}>
                                {product.status}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                      <div className="flex gap-2 ml-4">
                        <button
                          onClick={() => handleEditProduct(product)}
                          className="px-3 py-1 text-sm border border-blue-300 text-blue-600 rounded hover:bg-blue-50"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => handleDeleteProduct(product.id)}
                          className="px-3 py-1 text-sm border border-red-300 text-red-600 rounded hover:bg-red-50"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Orders Tab */}
          {activeTab === 'orders' && (
            <div className="p-6">
              <h2 className="text-xl font-semibold text-gray-900 mb-6">Your Orders</h2>
              <div className="space-y-4">
                {orders.map(order => (
                  <div key={order.id} className="border border-gray-200 rounded-lg p-4">
                    <div className="flex justify-between items-start mb-3">
                      <div>
                        <h4 className="font-semibold text-gray-900">Order #{order.id}</h4>
                        <p className="text-sm text-gray-500">{new Date(order.created_at).toLocaleString()}</p>
                      </div>
                      <div className="text-right">
                        <div className="font-semibold text-gray-900">${(order.total_cents / 100).toFixed(2)}</div>
                        <select
                          value={order.status}
                          onChange={(e) => handleUpdateOrderStatus(order.id, e.target.value)}
                          className="mt-1 text-sm border border-gray-300 rounded px-2 py-1"
                        >
                          <option value="PENDING">Pending</option>
                          <option value="PROCESSING">Processing</option>
                          <option value="SHIPPED">Shipped</option>
                          <option value="DELIVERED">Delivered</option>
                          <option value="CANCELLED">Cancelled</option>
                        </select>
                      </div>
                    </div>
                    <div className="border-t pt-3">
                      <p className="text-sm text-gray-600">
                        Customer: {order.user?.name || 'N/A'}
                      </p>
                      <div className="mt-2">
                        <p className="text-sm font-medium text-gray-700">Items:</p>
                        {order.order_items?.map((item: any, idx: number) => (
                          <div key={idx} className="text-sm text-gray-600 ml-4">
                            • {item.product?.title || 'Product'} × {item.quantity} = ${((item.price_cents * item.quantity) / 100).toFixed(2)}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Profile Tab */}
          {activeTab === 'profile' && (
            <div className="p-6">
              <h2 className="text-xl font-semibold text-gray-900 mb-6">Seller Profile</h2>
              <div className="max-w-2xl">
                <p className="text-gray-600">Profile management coming soon...</p>
                <p className="text-sm text-gray-500 mt-2">
                  You'll be able to update your store name, description, logo, and business information here.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
