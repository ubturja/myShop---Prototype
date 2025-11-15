import axios, { AxiosInstance, AxiosError } from 'axios';

// @ts-ignore - Vite env
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api';

// Types
export interface User {
  id: number;
  name: string;
  email: string;
  role: 'ADMIN' | 'CUSTOMER' | 'SELLER';
  wallet_address?: string;
  seller?: Seller;
}

export interface Seller {
  id: number;
  user_id: number;
  store_name: string;
  verified: boolean;
  rating: number;
  description?: string;
  logo_url?: string;
  business_info?: {
    email?: string;
    phone?: string;
    address?: string;
  };
  created_at: string;
  updated_at: string;
}

export interface Product {
  id: number;
  seller_id: number;
  title: string;
  description: string;
  price_cents: number;
  currency: string;
  sku: string;
  image_url?: string;
  category: string;
  tags: string[];
  is_quick_item: boolean;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface CartItem {
  id: number;
  user_id: number;
  product_id: number;
  quantity: number;
  store_id?: number;
  product?: Product;
  created_at: string;
  updated_at: string;
}

export interface GroupBuy {
  id: number;
  product_id: number;
  starter_user_id: number;
  target_size: number;
  team_price_cents: number;
  solo_price_cents: number;
  status: 'ACTIVE' | 'FULFILLED' | 'FAILED' | 'EXPIRED';
  expires_at: string;
  product?: Product;
  member_count?: number;
  progress_percentage?: number;
  savings?: number;
  current_price_cents?: number;
  created_at: string;
  updated_at: string;
}

export interface Order {
  id: number;
  user_id: number;
  seller_id: number;
  fulfillment_type: string;
  status: string;
  total_cents: number;
  currency: string;
  items: OrderItem[];
  created_at: string;
  updated_at: string;
}

export interface OrderItem {
  id: number;
  order_id: number;
  product_id: number;
  quantity: number;
  price_cents: number;
  product?: Product;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface GamificationReward {
  type: string;
  label: string;
  value: number;
  color: string;
  code?: string;
  expires_at?: string;
}

export interface GamificationEvent {
  id: number;
  user_id: number;
  type: string;
  reward: GamificationReward;
  used: boolean;
  used_at?: string;
  created_at: string;
  updated_at: string;
}

export interface Voucher {
  id: number;
  code: string;
  type: 'discount' | 'free_shipping';
  label: string;
  value: number;
  expires_at: string;
  is_expired: boolean;
  created_at: string;
}

export interface SpinResult {
  message: string;
  prize: GamificationReward;
  event_id: number;
  next_spin_at: string;
}

export interface Prize {
  label: string;
  color: string;
  probability: number;
}

export interface AuthResponse {
  user: User;
  access_token: string;
  token_type: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

// API Client Class
class ApiClient {
  private client: AxiosInstance;
  private token: string | null = null;

  constructor() {
    this.client = axios.create({
      baseURL: API_BASE_URL,
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
    });

    // Load token from localStorage
    this.token = localStorage.getItem('auth_token');
    if (this.token) {
      this.setAuthToken(this.token);
    }

    // Response interceptor for error handling
    this.client.interceptors.response.use(
      (response) => response,
      (error: AxiosError) => {
        if (error.response?.status === 401) {
          this.clearAuth();
          window.location.href = '/login';
        }
        return Promise.reject(error);
      }
    );
  }

  setAuthToken(token: string) {
    this.token = token;
    this.client.defaults.headers.common['Authorization'] = `Bearer ${token}`;
    localStorage.setItem('auth_token', token);
  }

  clearAuth() {
    this.token = null;
    delete this.client.defaults.headers.common['Authorization'];
    localStorage.removeItem('auth_token');
  }

  isAuthenticated(): boolean {
    return !!this.token;
  }

  // Auth endpoints
  async register(
    name: string,
    email: string,
    password: string,
    role?: 'CUSTOMER' | 'SELLER',
    businessName?: string,
    passwordConfirmation?: string
  ): Promise<AuthResponse> {
    const payload = {
      name,
      email,
      password,
      password_confirmation: passwordConfirmation || password,
      role,
      business_name: businessName,
    };
    
    console.log('Registration payload:', payload);
    
    const response = await this.client.post<AuthResponse>('/auth/register', payload);
    this.setAuthToken(response.data.access_token);
    return response.data;
  }

  async login(email: string, password: string, role?: 'ADMIN' | 'CUSTOMER' | 'SELLER'): Promise<AuthResponse> {
    const response = await this.client.post<AuthResponse>('/auth/login', {
      email,
      password,
      role,
    });
    this.setAuthToken(response.data.access_token);
    return response.data;
  }

  async logout(): Promise<void> {
    await this.client.post('/auth/logout');
    this.clearAuth();
  }

  async getUser(): Promise<User> {
    const response = await this.client.get<User>('/user');
    return response.data;
  }

  // Product endpoints
  async getProducts(params?: {
    page?: number;
    per_page?: number;
    category?: string;
    is_quick_item?: boolean;
  }): Promise<PaginatedResponse<Product>> {
    const response = await this.client.get<PaginatedResponse<Product>>('/products', {
      params,
    });
    return response.data;
  }

  async getProduct(id: number): Promise<Product> {
    const response = await this.client.get<{ product: Product }>(`/products/${id}`);
    return response.data.product;
  }

  // Cart endpoints
  async getCart(): Promise<CartItem[]> {
    const response = await this.client.get<{ items: CartItem[] }>('/cart');
    return response.data.items;
  }

  async addToCart(productId: number, quantity: number, storeId?: number): Promise<CartItem> {
    const response = await this.client.post<{ cart_item: CartItem }>('/cart', {
      product_id: productId,
      quantity,
      store_id: storeId,
    });
    return response.data.cart_item;
  }

  async updateCartItem(id: number, quantity: number): Promise<CartItem> {
    const response = await this.client.put<{ cart_item: CartItem }>(`/cart/${id}`, {
      quantity,
    });
    return response.data.cart_item;
  }

  async removeFromCart(id: number): Promise<void> {
    await this.client.delete(`/cart/${id}`);
  }

  async clearCart(): Promise<void> {
    await this.client.delete('/cart');
  }

  // Checkout endpoints
  async getOrders(): Promise<Order[]> {
    const response = await this.client.get<{ data: Order[] }>('/orders');
    return response.data.data;
  }

  async checkoutQuickLocal(
    coordinates: {
      latitude: number;
      longitude: number;
    },
    paymentMethod: 'credit_card' | 'crypto' = 'credit_card',
    walletAddress?: string,
    voucherCode?: string
  ): Promise<Order[]> {
    const response = await this.client.post<{ orders: Order[] }>('/checkout', {
      fulfillment_type: 'quick_local',
      coordinates,
      payment_method: paymentMethod,
      ...(walletAddress && { wallet_address: walletAddress }),
      ...(voucherCode && { voucher_code: voucherCode }),
    });
    return response.data.orders;
  }

  async checkoutStandard(
    shippingAddress: {
      street: string;
      city: string;
      state: string;
      postal_code: string;
      country: string;
    },
    paymentMethod: 'credit_card' | 'crypto' = 'credit_card',
    walletAddress?: string,
    voucherCode?: string
  ): Promise<Order[]> {
    const response = await this.client.post<{ orders: Order[] }>('/checkout', {
      fulfillment_type: 'standard',
      shipping_address: shippingAddress,
      payment_method: paymentMethod,
      ...(walletAddress && { wallet_address: walletAddress }),
      ...(voucherCode && { voucher_code: voucherCode }),
    });
    return response.data.orders;
  }

  async checkoutGroupBuy(
    groupBuyId: number,
    paymentMethod: 'credit_card' | 'crypto' = 'credit_card',
    walletAddress?: string,
    voucherCode?: string
  ): Promise<Order[]> {
    const response = await this.client.post<{ orders: Order[] }>('/checkout', {
      fulfillment_type: 'group_buy',
      group_buy_id: groupBuyId,
      payment_method: paymentMethod,
      ...(walletAddress && { wallet_address: walletAddress }),
      ...(voucherCode && { voucher_code: voucherCode }),
    });
    return response.data.orders;
  }

  // Group Buy endpoints
  async getGroupBuys(params?: {
    status?: string;
    product_id?: number;
  }): Promise<GroupBuy[]> {
    const response = await this.client.get<PaginatedResponse<GroupBuy>>('/group-buys', {
      params,
    });
    return response.data.data;
  }

  async getGroupBuy(id: number): Promise<GroupBuy> {
    const response = await this.client.get<{ group_buy: GroupBuy }>(`/group-buys/${id}`);
    return response.data.group_buy;
  }

  async createGroupBuy(data: {
    product_id: number;
    target_size: number;
    team_price_cents: number;
    solo_price_cents: number;
    expires_at: string;
  }): Promise<GroupBuy> {
    const response = await this.client.post<{ group_buy: GroupBuy }>('/group-buys', data);
    return response.data.group_buy;
  }

  async joinGroupBuy(id: number): Promise<void> {
    await this.client.post(`/group-buys/${id}/join`);
  }

  async leaveGroupBuy(id: number): Promise<void> {
    await this.client.post(`/group-buys/${id}/leave`);
  }

  // AI Assistant endpoints
  async chatWithAssistant(
    message: string,
    conversationHistory?: ChatMessage[]
  ): Promise<{ reply: string; products?: Product[] }> {
    const response = await this.client.post<{
      response: string;
      products?: Array<{
        id: number;
        title: string;
        description: string;
        price: string;
        category: string;
        similarity_score: number;
      }>;
    }>('/ai/assistant', {
      message,
      conversation_history: conversationHistory,
    });
    
    // If products are returned, fetch full details
    let fullProducts: Product[] | undefined;
    if (response.data.products && response.data.products.length > 0) {
      const productIds = response.data.products.map(p => p.id);
      try {
        const productsResponse = await this.client.get<{ data: Product[] }>('/products', {
          params: { ids: productIds.join(','), limit: productIds.length }
        });
        fullProducts = productsResponse.data.data;
      } catch (error) {
        console.error('Failed to fetch full product details:', error);
        fullProducts = undefined;
      }
    }
    
    return {
      reply: response.data.response,
      products: fullProducts,
    };
  }

  async getRecommendations(params: {
    product_id?: number;
    query?: string;
    n?: number;
    category?: string;
  }): Promise<Product[]> {
    const response = await this.client.get<{ recommendations: Product[] }>(
      '/ai/recommendations',
      { params }
    );
    return response.data.recommendations;
  }

  // Gamification endpoints
  async spin(): Promise<SpinResult> {
    const response = await this.client.post<SpinResult>('/gamification/spin');
    return response.data;
  }

  async getRewards(): Promise<{
    rewards: GamificationEvent[];
    can_spin_today: boolean;
    next_spin_at?: string;
  }> {
    const response = await this.client.get<{
      rewards: GamificationEvent[];
      can_spin_today: boolean;
      next_spin_at?: string;
    }>('/gamification/rewards');
    return response.data;
  }

  async getPrizes(): Promise<Prize[]> {
    const response = await this.client.get<{ prizes: Prize[] }>('/gamification/prizes');
    return response.data.prizes;
  }

  async getVouchers(): Promise<Voucher[]> {
    const response = await this.client.get<{ vouchers: Voucher[]; count: number }>('/gamification/vouchers');
    return response.data.vouchers;
  }

  // Seller endpoints
  async becomeSeller(data: {
    store_name: string;
    description?: string;
    business_email?: string;
    business_phone?: string;
    business_address?: string;
  }): Promise<{ user: User; seller: Seller }> {
    const response = await this.client.post<{ user: User; seller: Seller }>(
      '/seller/become',
      data
    );
    return response.data;
  }

  async getSellerProfile(): Promise<{ seller: Seller }> {
    const response = await this.client.get<{ seller: Seller }>('/seller/profile');
    return response.data;
  }

  async updateSellerProfile(data: {
    store_name?: string;
    description?: string;
    logo_url?: string;
    business_email?: string;
    business_phone?: string;
    business_address?: string;
  }): Promise<{ seller: Seller }> {
    const response = await this.client.put<{ seller: Seller }>('/seller/profile', data);
    return response.data;
  }

  async getSellerStats(): Promise<{
    stats: {
      total_products: number;
      active_products: number;
      total_orders: number;
      pending_orders: number;
      completed_orders: number;
      total_revenue_cents: number;
      total_revenue: number;
      seller_rating: number;
      verified: boolean;
    };
    recent_products: Product[];
    recent_orders: Order[];
  }> {
    const response = await this.client.get('/seller/stats');
    return response.data;
  }

  async getSellerProducts(params?: {
    status?: string;
    search?: string;
    sort_by?: string;
    sort_order?: 'asc' | 'desc';
    per_page?: number;
    page?: number;
  }): Promise<PaginatedResponse<Product>> {
    const response = await this.client.get<PaginatedResponse<Product>>(
      '/seller/products',
      { params }
    );
    return response.data;
  }

  async createProduct(data: {
    title: string;
    description: string;
    price_cents: number;
    category: string;
    sku?: string;
    image_url?: string;
    tags?: string[];
    is_quick_item?: boolean;
    stock_quantity?: number;
  }): Promise<Product> {
    const response = await this.client.post<Product>('/seller/products', data);
    return response.data;
  }

  async updateProduct(
    id: number,
    data: {
      title?: string;
      description?: string;
      price_cents?: number;
      category?: string;
      sku?: string;
      image_url?: string;
      tags?: string[];
      is_quick_item?: boolean;
      stock_quantity?: number;
      status?: string;
    }
  ): Promise<Product> {
    const response = await this.client.put<Product>(`/seller/products/${id}`, data);
    return response.data;
  }

  async deleteProduct(id: number): Promise<void> {
    await this.client.delete(`/seller/products/${id}`);
  }

  async getSellerOrders(params?: {
    status?: string;
    from_date?: string;
    to_date?: string;
    sort_by?: string;
    sort_order?: 'asc' | 'desc';
    per_page?: number;
    page?: number;
  }): Promise<PaginatedResponse<Order>> {
    const response = await this.client.get<PaginatedResponse<Order>>(
      '/seller/orders',
      { params }
    );
    return response.data;
  }

  async updateOrderStatus(
    orderId: number,
    status: 'PENDING' | 'PROCESSING' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED'
  ): Promise<{ order: Order }> {
    const response = await this.client.put<{ order: Order }>(
      `/seller/orders/${orderId}/status`,
      { status }
    );
    return response.data;
  }
}

// Export singleton instance
const api = new ApiClient();
export default api;
