/**
 * Web3 Service for MetaMask Integration
 * Handles wallet connection and crypto payments
 */

interface Window {
  ethereum?: any;
}

declare const window: Window;

export interface WalletConnection {
  address: string;
  chainId: string;
  balance?: string;
}

class Web3Service {
  private isMetaMaskInstalled(): boolean {
    return typeof window !== 'undefined' && typeof window.ethereum !== 'undefined';
  }

  /**
   * Check if MetaMask is installed
   */
  checkMetaMask(): { installed: boolean; message?: string } {
    if (!this.isMetaMaskInstalled()) {
      return {
        installed: false,
        message: 'MetaMask is not installed. Please install MetaMask extension.',
      };
    }
    return { installed: true };
  }

  /**
   * Connect to MetaMask wallet
   */
  async connectWallet(): Promise<WalletConnection> {
    if (!this.isMetaMaskInstalled()) {
      throw new Error('MetaMask is not installed');
    }

    try {
      // Request account access
      const accounts = await window.ethereum.request({
        method: 'eth_requestAccounts',
      });

      if (!accounts || accounts.length === 0) {
        throw new Error('No accounts found');
      }

      // Get chain ID
      const chainId = await window.ethereum.request({
        method: 'eth_chainId',
      });

      // Get balance
      const balance = await window.ethereum.request({
        method: 'eth_getBalance',
        params: [accounts[0], 'latest'],
      });

      return {
        address: accounts[0],
        chainId,
        balance: this.weiToEth(balance),
      };
    } catch (error: any) {
      if (error.code === 4001) {
        throw new Error('User rejected the connection request');
      }
      throw new Error(error.message || 'Failed to connect to MetaMask');
    }
  }

  /**
   * Get current connected account
   */
  async getCurrentAccount(): Promise<string | null> {
    if (!this.isMetaMaskInstalled()) {
      return null;
    }

    try {
      const accounts = await window.ethereum.request({
        method: 'eth_accounts',
      });
      return accounts && accounts.length > 0 ? accounts[0] : null;
    } catch (error) {
      console.error('Error getting current account:', error);
      return null;
    }
  }

  /**
   * Get wallet balance
   */
  async getBalance(address: string): Promise<string> {
    if (!this.isMetaMaskInstalled()) {
      throw new Error('MetaMask is not installed');
    }

    try {
      const balance = await window.ethereum.request({
        method: 'eth_getBalance',
        params: [address, 'latest'],
      });
      return this.weiToEth(balance);
    } catch (error) {
      throw new Error('Failed to get balance');
    }
  }

  /**
   * Send payment transaction
   */
  async sendPayment(params: {
    to: string;
    amount: string; // Amount in ETH
    from?: string;
  }): Promise<string> {
    if (!this.isMetaMaskInstalled()) {
      throw new Error('MetaMask is not installed');
    }

    try {
      const accounts = await window.ethereum.request({
        method: 'eth_accounts',
      });

      if (!accounts || accounts.length === 0) {
        throw new Error('No connected account. Please connect your wallet first.');
      }

      const fromAddress = params.from || accounts[0];

      // Convert amount to Wei (1 ETH = 10^18 Wei)
      const amountInWei = this.ethToWei(params.amount);

      // Send transaction
      const txHash = await window.ethereum.request({
        method: 'eth_sendTransaction',
        params: [
          {
            from: fromAddress,
            to: params.to,
            value: amountInWei,
            gas: '0x5208', // 21000 in hex (standard gas for simple transfer)
          },
        ],
      });

      return txHash;
    } catch (error: any) {
      if (error.code === 4001) {
        throw new Error('User rejected the transaction');
      }
      throw new Error(error.message || 'Transaction failed');
    }
  }

  /**
   * Listen for account changes
   */
  onAccountsChanged(callback: (accounts: string[]) => void): void {
    if (this.isMetaMaskInstalled()) {
      window.ethereum.on('accountsChanged', callback);
    }
  }

  /**
   * Listen for chain changes
   */
  onChainChanged(callback: (chainId: string) => void): void {
    if (this.isMetaMaskInstalled()) {
      window.ethereum.on('chainChanged', callback);
    }
  }

  /**
   * Remove event listeners
   */
  removeAllListeners(): void {
    if (this.isMetaMaskInstalled()) {
      window.ethereum.removeAllListeners();
    }
  }

  /**
   * Convert Wei to ETH
   */
  private weiToEth(wei: string): string {
    const weiValue = parseInt(wei, 16);
    const ethValue = weiValue / Math.pow(10, 18);
    return ethValue.toFixed(6);
  }

  /**
   * Convert ETH to Wei (as hex string)
   */
  private ethToWei(eth: string): string {
    const weiValue = Math.floor(parseFloat(eth) * Math.pow(10, 18));
    return '0x' + weiValue.toString(16);
  }

  /**
   * Format address for display (0x1234...5678)
   */
  formatAddress(address: string): string {
    if (!address || address.length < 10) return address;
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  }

  /**
   * Get network name from chain ID
   */
  getNetworkName(chainId: string): string {
    const networks: { [key: string]: string } = {
      '0x1': 'Ethereum Mainnet',
      '0x5': 'Goerli Testnet',
      '0x89': 'Polygon Mainnet',
      '0x13881': 'Mumbai Testnet',
      '0xa4b1': 'Arbitrum One',
      '0xa': 'Optimism',
    };
    return networks[chainId] || `Chain ${chainId}`;
  }
}

export default new Web3Service();
