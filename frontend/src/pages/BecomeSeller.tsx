import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import authService from '../services/auth';

export default function BecomeSeller() {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    store_name: '',
    description: '',
    business_email: '',
    business_phone: '',
    business_address: '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      if (!formData.store_name.trim()) {
        throw new Error('Store name is required');
      }

      const response = await api.becomeSeller(formData);
      
      // Update local storage with new user data
      authService.setUser(response.user);
      
      // Dispatch storage event to update UI
      window.dispatchEvent(new StorageEvent('storage', {
        key: 'auth_user',
        newValue: JSON.stringify(response.user),
      }));

      alert(`🎉 Congratulations! Your seller account "${formData.store_name}" has been created successfully!\n\n⚠️ Please log out and log back in to access your seller dashboard with full permissions.`);
      
      // Redirect to homepage and suggest logout
      navigate('/');
    } catch (err: any) {
      console.error('Become seller error:', err);
      setError(err.response?.data?.message || err.message || 'Failed to create seller account');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-blue-50 py-12">
      <div className="max-w-3xl mx-auto px-4">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-gray-900 mb-4">
            🚀 Become a Seller
          </h1>
          <p className="text-lg text-gray-600">
            Start selling your products on myShop marketplace
          </p>
          <p className="text-sm text-gray-500 mt-2">
            Join thousands of successful sellers and reach millions of customers
          </p>
        </div>

        {/* Benefits Section */}
        <div className="bg-white rounded-lg shadow-md p-6 mb-6">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">Why Sell with Us?</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex items-start">
              <div className="flex-shrink-0">
                <span className="text-2xl">💰</span>
              </div>
              <div className="ml-3">
                <h3 className="font-semibold text-gray-900">Great Margins</h3>
                <p className="text-sm text-gray-600">Keep more of what you earn with our competitive fees</p>
              </div>
            </div>
            <div className="flex items-start">
              <div className="flex-shrink-0">
                <span className="text-2xl">🌍</span>
              </div>
              <div className="ml-3">
                <h3 className="font-semibold text-gray-900">Wide Reach</h3>
                <p className="text-sm text-gray-600">Access millions of potential customers</p>
              </div>
            </div>
            <div className="flex items-start">
              <div className="flex-shrink-0">
                <span className="text-2xl">📊</span>
              </div>
              <div className="ml-3">
                <h3 className="font-semibold text-gray-900">Analytics</h3>
                <p className="text-sm text-gray-600">Track your sales and performance in real-time</p>
              </div>
            </div>
            <div className="flex items-start">
              <div className="flex-shrink-0">
                <span className="text-2xl">🛡️</span>
              </div>
              <div className="ml-3">
                <h3 className="font-semibold text-gray-900">Secure Payments</h3>
                <p className="text-sm text-gray-600">Get paid quickly and securely</p>
              </div>
            </div>
          </div>
        </div>

        {/* Registration Form */}
        <div className="bg-white rounded-lg shadow-md p-8">
          <h2 className="text-2xl font-bold text-gray-900 mb-6">Seller Registration</h2>

          {error && (
            <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-6">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Store Name */}
            <div>
              <label htmlFor="store_name" className="block text-sm font-medium text-gray-700 mb-2">
                Store Name *
              </label>
              <input
                type="text"
                id="store_name"
                name="store_name"
                value={formData.store_name}
                onChange={handleChange}
                required
                className="w-full px-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="e.g., Tech Paradise, Fashion Hub"
              />
              <p className="text-xs text-gray-500 mt-1">
                Choose a unique name that represents your brand
              </p>
            </div>

            {/* Description */}
            <div>
              <label htmlFor="description" className="block text-sm font-medium text-gray-700 mb-2">
                Store Description
              </label>
              <textarea
                id="description"
                name="description"
                value={formData.description}
                onChange={handleChange}
                rows={4}
                className="w-full px-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="Tell customers about your store and what makes it special..."
              />
              <p className="text-xs text-gray-500 mt-1">
                Optional: Help customers understand what you sell
              </p>
            </div>

            {/* Business Contact Information */}
            <div className="border-t pt-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Business Contact (Optional)</h3>
              
              <div className="space-y-4">
                <div>
                  <label htmlFor="business_email" className="block text-sm font-medium text-gray-700 mb-2">
                    Business Email
                  </label>
                  <input
                    type="email"
                    id="business_email"
                    name="business_email"
                    value={formData.business_email}
                    onChange={handleChange}
                    className="w-full px-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    placeholder="contact@yourstore.com"
                  />
                </div>

                <div>
                  <label htmlFor="business_phone" className="block text-sm font-medium text-gray-700 mb-2">
                    Business Phone
                  </label>
                  <input
                    type="tel"
                    id="business_phone"
                    name="business_phone"
                    value={formData.business_phone}
                    onChange={handleChange}
                    className="w-full px-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    placeholder="+1 (555) 123-4567"
                  />
                </div>

                <div>
                  <label htmlFor="business_address" className="block text-sm font-medium text-gray-700 mb-2">
                    Business Address
                  </label>
                  <textarea
                    id="business_address"
                    name="business_address"
                    value={formData.business_address}
                    onChange={handleChange}
                    rows={3}
                    className="w-full px-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    placeholder="123 Business St, City, State, ZIP"
                  />
                </div>
              </div>
            </div>

            {/* Terms */}
            <div className="bg-blue-50 border border-blue-200 rounded-md p-4">
              <p className="text-sm text-blue-800">
                <strong>Note:</strong> By creating a seller account, you agree to our Seller Terms and Conditions. 
                Your account will be reviewed and verified by our team within 24-48 hours.
              </p>
            </div>

            {/* Submit Button */}
            <div className="flex gap-4">
              <button
                type="button"
                onClick={() => navigate('/')}
                className="flex-1 px-6 py-3 border border-gray-300 text-gray-700 rounded-md font-semibold hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 px-6 py-3 bg-blue-600 text-white rounded-md font-semibold hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
              >
                {loading ? 'Creating Seller Account...' : 'Create Seller Account'}
              </button>
            </div>
          </form>
        </div>

        {/* FAQ */}
        <div className="mt-8 bg-white rounded-lg shadow-md p-6">
          <h2 className="text-xl font-bold text-gray-900 mb-4">Frequently Asked Questions</h2>
          <div className="space-y-4">
            <div>
              <h3 className="font-semibold text-gray-900">How long does verification take?</h3>
              <p className="text-sm text-gray-600 mt-1">
                Most accounts are verified within 24-48 hours. You'll receive an email once approved.
              </p>
            </div>
            <div>
              <h3 className="font-semibold text-gray-900">What are the fees?</h3>
              <p className="text-sm text-gray-600 mt-1">
                We charge a small commission on each sale. Details will be provided after approval.
              </p>
            </div>
            <div>
              <h3 className="font-semibold text-gray-900">Can I switch back to a customer account?</h3>
              <p className="text-sm text-gray-600 mt-1">
                Yes, you can contact support to convert back, but you'll lose access to seller features.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
