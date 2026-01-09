import React from "react";
import { useEffect, useState } from "react";
import "./Connectwallet.css";

function App() {
  const [walletAddress, setWalletAddress] = useState("");
  const [copied, setCopied] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState(null);
  const [network, setNetwork] = useState(null);
  const [isWrongNetwork, setIsWrongNetwork] = useState(false);

  useEffect(() => {
    // Check if user manually disconnected
    const isDisconnected = localStorage.getItem("walletDisconnected");
    if (isDisconnected !== "true") {
      getCurrentWalletConnected();
    } else {
      // User has disconnected, keep wallet empty
      setWalletAddress("");
      setIsConnected(false);
    }
    addWalletListener();
  }, []);

  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (!e.target.closest('.wallet-container')) {
        setShowMenu(false);
      }
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  const connectWallet = async () => {
    if (typeof window == "undefined" || typeof window.ethereum == "undefined") {
      setError("MetaMask is not installed. Please install it to continue.");
      return;
    }

    try {
      setError(null);
      /* MetaMask is installed */
      const accounts = await window.ethereum.request({
        method: "eth_requestAccounts",
      });
      
      if (!accounts || accounts.length === 0) {
        setError("No accounts found. Please try again.");
        return;
      }

      setWalletAddress(accounts[0]);
      setIsConnected(true);
      localStorage.removeItem("walletDisconnected");
      console.log("Connected to:", accounts[0]);
      setShowMenu(false);
      await checkNetwork();
    } catch (err) {
      if (err.code === 4001) {
        setError("Connection rejected. Please approve the request in MetaMask.");
      } else if (err.code === -32002) {
        setError("Request already pending. Please check MetaMask.");
      } else {
        setError("Failed to connect wallet. Please try again.");
      }
      console.error("Connection error:", err);
    }
  };

  const getCurrentWalletConnected = async () => {
    if (typeof window == "undefined" || typeof window.ethereum == "undefined") {
      setError("MetaMask is not installed.");
      setIsConnected(false);
      return;
    }

    try {
      const accounts = await window.ethereum.request({
        method: "eth_accounts",
      });

      if (accounts.length > 0) {
        setWalletAddress(accounts[0]);
        setIsConnected(true);
        localStorage.removeItem("walletDisconnected");
        setError(null);
        console.log("Auto-connected to:", accounts[0]);
        await checkNetwork();
      } else {
        setWalletAddress("");
        setIsConnected(false);
      }
    } catch (err) {
      setError("Failed to retrieve wallet accounts.");
      setIsConnected(false);
      console.error("Account retrieval error:", err);
    }
  };

  const checkNetwork = async () => {
    if (typeof window == "undefined" || typeof window.ethereum == "undefined") {
      return;
    }

    try {
      const chainId = await window.ethereum.request({ method: 'eth_chainId' });
      const networks = {
        '0x1': 'Ethereum Mainnet',
        '0x5': 'Goerli Testnet',
        '0xaa36a7': 'Sepolia Testnet',
        '0x539': 'Localhost',
        '0x7a69': 'Hardhat Network'
      };
      
      setNetwork(networks[chainId] || `Chain ID: ${chainId}`);
      
      // Check if it's localhost/Hardhat (expected network for this dApp)
      const expectedNetworks = ['0x539', '0x7a69'];
      setIsWrongNetwork(!expectedNetworks.includes(chainId));
    } catch (err) {
      console.error("Network check error:", err);
    }
  };

  const addWalletListener = async () => {
    if (typeof window == "undefined" || typeof window.ethereum == "undefined") {
      return;
    }

    window.ethereum.on("accountsChanged", (accounts) => {
      const isDisconnected = localStorage.getItem("walletDisconnected");
      
      if (isDisconnected === "true") {
        // User has manually disconnected, don't auto-reconnect
        setWalletAddress("");
        setIsConnected(false);
        return;
      }

      if (accounts.length > 0) {
        setWalletAddress(accounts[0]);
        setIsConnected(true);
        localStorage.removeItem("walletDisconnected");
        setError(null);
        console.log("Account switched to:", accounts[0]);
        checkNetwork();
      } else {
        setWalletAddress("");
        setIsConnected(false);
        setError("Wallet disconnected in MetaMask.");
      }
    });

    window.ethereum.on("chainChanged", async () => {
      console.log("Network changed. Checking network...");
      await checkNetwork();
    });

    window.ethereum.on("disconnect", () => {
      setWalletAddress("");
      setIsConnected(false);
      setError("Wallet disconnected. Please reconnect.");
      localStorage.setItem("walletDisconnected", "true");
    });
  };

  const copyToClipboard = async () => {
    if (walletAddress && walletAddress.length > 0) {
      try {
        await navigator.clipboard.writeText(walletAddress);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch (err) {
        setError("Failed to copy address.");
        console.error("Copy error:", err);
      }
    }
  };

  const disconnectWallet = () => {
    setWalletAddress("");
    setIsConnected(false);
    localStorage.setItem("walletDisconnected", "true");
    setShowMenu(false);
    setError(null);
  };

  return (
    <div className="wallet-container">
      <button 
        className={`connect-btn ${copied ? 'copied' : ''} ${error ? 'error' : ''} ${isWrongNetwork ? 'wrong-network' : ''}`} 
        onClick={() => {
          if (walletAddress && walletAddress.length > 0) {
            setShowMenu(!showMenu);
          } else {
            connectWallet();
          }
        }}
        title={error ? error : (walletAddress ? "Click to open wallet menu" : "Connect your wallet")}
      >
        <i className={`fa-solid ${error ? 'fa-exclamation-circle' : 'fa-wallet'}`}></i>
        <span className="btn-txt">
          {error ? "Error" : (walletAddress && walletAddress.length > 0
            ? `${walletAddress.substring(
                0,
                6
              )}...${walletAddress.substring(38)}`
            : "Connect Wallet")}
        </span>
        {walletAddress && walletAddress.length > 0 && !error && (
          <span className={`network-badge ${isWrongNetwork ? 'wrong' : 'correct'}`}>
            {isWrongNetwork && <i className="fa-solid fa-exclamation-triangle"></i>}
            {network || "Unknown"}
          </span>
        )}
        {walletAddress && walletAddress.length > 0 && !error && (
          <i className={`fa-solid fa-chevron-down chevron ${showMenu ? 'open' : ''}`}></i>
        )}
      </button>

      {error && (
        <div className="error-tooltip">
          <i className="fa-solid fa-exclamation-triangle"></i>
          <span>{error}</span>
          <button className="error-close" onClick={() => setError(null)}>
            <i className="fa-solid fa-times"></i>
          </button>
        </div>
      )}

      {showMenu && walletAddress && walletAddress.length > 0 && (
        <div className="wallet-menu">
          <button className="menu-item disconnect-item" onClick={disconnectWallet}>
            <i className="fa-solid fa-sign-out-alt"></i>
            <span>Disconnect</span>
          </button>
        </div>
      )}
    </div>
  );
}

export default App;
