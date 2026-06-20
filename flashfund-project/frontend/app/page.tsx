'use client';
import { useState, useEffect } from 'react';
import axios from 'axios';
import { ethers } from 'ethers';

interface User {
  id: string;
  role: string;
  company_name: string;
  wallet_address: string;
  kyb_status: string;
}

export default function SMEDashboard() {
  const [debtorName, setDebtorName] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [message, setMessage] = useState('');
  const [isSuccess, setIsSuccess] = useState(true);
  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(false);

  // Localhost tarmog'ini MetaMask'ga avtomatik qo'shish funksiyasi
  const addLocalhostNetwork = async () => {
    if (typeof window !== 'undefined' && typeof (window as any).ethereum !== 'undefined') {
      try {
        await (window as any).ethereum.request({
          method: 'wallet_addEthereumChain',
          params: [{
            chainId: '0x7a69', // 31337 in hex
            chainName: 'Hardhat Localhost',
            nativeCurrency: {
              name: 'Ethereum',
              symbol: 'ETH',
              decimals: 18
            },
            rpcUrls: ['http://127.0.0.1:8545']
          }]
        });
      } catch (err) {
        console.error("Tarmoqni qo'shishda xatolik:", err);
      }
    } else {
      alert("Iltimos, MetaMask kengaytmasini o'rnating!");
    }
  };

  // MetaMask hamyonini tekshirish va ulanish
  const connectWallet = async () => {
    if (typeof window !== 'undefined' && typeof (window as any).ethereum !== 'undefined') {
      try {
        setLoading(true);
        const provider = new ethers.BrowserProvider((window as any).ethereum);
        const signer = await provider.getSigner();
        const address = await signer.getAddress();
        setWalletAddress(address);

        // Backendga login/register so'rovini yuborish
        const response = await axios.post('http://localhost:3001/api/auth/login', {
          wallet_address: address,
          role: 'SME',
          company_name: companyName || 'Kompaniya ' + address.slice(0, 6)
        });

        if (response.data.success) {
          setCurrentUser(response.data.user);
          setCompanyName(response.data.user.company_name);
        }
        setLoading(false);
      } catch (err) {
        console.error(err);
        setMessage('❌ Hamyonni ulashda yoki ro\'yxatdan o\'tishda xatolik!');
        setIsSuccess(false);
        setLoading(false);
      }
    } else {
      alert('Iltimos, MetaMask kengaytmasini brauzeringizga o‘rnating!');
    }
  };

  // Agar sahifa yuklanganda hamyon allaqachon ulangan bo'lsa, avtomatik ulash
  useEffect(() => {
    const checkConnection = async () => {
      if (typeof window !== 'undefined' && typeof (window as any).ethereum !== 'undefined') {
        const provider = new ethers.BrowserProvider((window as any).ethereum);
        const accounts = await provider.listAccounts();
        if (accounts.length > 0) {
          const address = await accounts[0].getAddress();
          setWalletAddress(address);
          
          try {
            const response = await axios.post('http://localhost:3001/api/auth/login', {
              wallet_address: address,
              role: 'SME',
              company_name: 'Avto Kompaniya'
            });
            if (response.data.success) {
              setCurrentUser(response.data.user);
              setCompanyName(response.data.user.company_name);
            }
          } catch (e) {
            console.error("Autologin failed:", e);
          }
        }
      }
    };
    checkConnection();
  }, []);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      setMessage('⚠️ Iltimos, avval MetaMask hamyoningizni ulang!');
      setIsSuccess(false);
      return;
    }

    try {
      setMessage('Yuklanmoqda...');
      const response = await axios.post('http://localhost:3001/api/invoices/upload', {
        sme_id: currentUser.id,
        debtor_name: debtorName,
        total_amount: parseFloat(amount),
        maturity_date: date
      });

      if (response.data.success) {
        setMessage('✅ Invoys muvaffaqiyatli yuklandi va tasdiqlash uchun yuborildi!');
        setIsSuccess(true);
        setDebtorName('');
        setAmount('');
        setDate('');
      }
    } catch (error) {
      setMessage('❌ Xatolik yuz berdi. Backend yoki ma\'lumotlar bazasi ishlayotganini tekshiring.');
      setIsSuccess(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 text-gray-100 flex flex-col font-sans">
      {/* Premium Navigatsiya paneli */}
      <nav className="flex justify-between items-center py-4 px-8 border-b border-white/10 backdrop-blur-md bg-slate-950/40 sticky top-0 z-50">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-500 to-violet-600 flex items-center justify-center font-bold text-white shadow-lg shadow-indigo-500/30">
            FF
          </div>
          <span className="text-xl font-bold bg-gradient-to-r from-indigo-400 to-violet-400 bg-clip-text text-transparent">FlashFund</span>
        </div>
        <div className="flex items-center space-x-8">
          <div className="flex space-x-6">
            <a href="/" className="text-sm font-semibold text-indigo-400 border-b-2 border-indigo-500 pb-1">SME Kabineti</a>
            <a href="/marketplace" className="text-sm font-semibold text-gray-400 hover:text-white transition pb-1">Marketplace</a>
          </div>
          
          <div className="flex items-center space-x-3">
            <button 
              onClick={addLocalhostNetwork}
              className="px-4 py-2 rounded-xl font-semibold text-xs bg-slate-800 hover:bg-slate-700 text-indigo-300 border border-slate-700/50 transition duration-300 active:scale-95 cursor-pointer"
            >
              🔌 Localhost tarmog'ini qo'shish
            </button>

            <button 
              onClick={connectWallet}
              disabled={loading}
              className={`px-5 py-2 rounded-xl font-semibold text-xs transition duration-300 flex items-center space-x-2 border shadow-lg ${
                walletAddress 
                  ? 'bg-emerald-950/40 text-emerald-400 border-emerald-500/30 hover:bg-emerald-900/40' 
                  : 'bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white border-transparent shadow-indigo-500/20 hover:scale-[1.02]'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${walletAddress ? 'bg-emerald-400 animate-pulse' : 'bg-indigo-300'}`}></span>
              <span>
                {walletAddress 
                  ? `Ulangan: ${walletAddress.slice(0, 6)}...${walletAddress.slice(-4)}` 
                  : 'MetaMask Ulanishi'}
              </span>
            </button>
          </div>
        </div>
      </nav>

      {/* Asosiy qism */}
      <main className="flex-1 flex items-center justify-center p-6 md:p-12">
        <div className="w-full max-w-xl backdrop-blur-lg bg-white/5 border border-white/10 p-8 rounded-2xl shadow-[0_0_50px_rgba(99,102,241,0.1)] relative overflow-hidden">
          {/* Bezak yorug'liklari */}
          <div className="absolute -top-10 -left-10 w-40 h-40 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none"></div>
          <div className="absolute -bottom-10 -right-10 w-40 h-40 bg-violet-500/10 rounded-full blur-3xl pointer-events-none"></div>

          <div className="relative">
            <h1 className="text-3xl font-extrabold text-white tracking-tight mb-2">FlashFund: SME Kabineti</h1>
            <p className="text-sm text-gray-400 mb-8">Invoysingizni blokcheynga joylang va investitsiyalarni darhol jalb qiling.</p>

            {/* Hamyon ulanmagan holat uchun bildirishnoma */}
            {!walletAddress && (
              <div className="p-4 mb-6 rounded-xl bg-indigo-950/30 border border-indigo-500/20 text-indigo-300 text-sm">
                💡 Tizimga invoys yuklash uchun avval o'ng yuqoridagi **MetaMask Ulanishi** tugmasi orqali hamyoningizni ulang.
              </div>
            )}

            <form onSubmit={handleUpload} className="space-y-5">
              {/* Kompaniya Nomi (Faqat hamyon ulangan va birinchi marta kirayotganda) */}
              {walletAddress && currentUser && (
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-indigo-300 mb-2">Kompaniyangiz Nomi (SME)</label>
                  <input 
                    type="text" 
                    required
                    className="w-full bg-slate-950/60 border border-white/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-indigo-500 transition text-gray-200"
                    placeholder="Masalan: Sardor MChJ"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-indigo-300 mb-2">Qarzdor Nomi (Debtor)</label>
                <input 
                  type="text" 
                  required
                  className="w-full bg-slate-950/60 border border-white/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-indigo-500 transition text-gray-200"
                  placeholder="Masalan: Korzinka Supermarket"
                  value={debtorName}
                  onChange={(e) => setDebtorName(e.target.value)}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-indigo-300 mb-2">Invoys Summasi ($)</label>
                <div className="relative">
                  <span className="absolute left-4 top-3.5 text-gray-500 text-sm font-semibold">$</span>
                  <input 
                    type="number" 
                    required
                    min="1"
                    className="w-full bg-slate-950/60 border border-white/10 rounded-xl pl-8 pr-4 py-3 text-sm focus:outline-none focus:border-indigo-500 transition text-gray-200"
                    placeholder="10000"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-indigo-300 mb-2">To'lov muddati (Maturity Date)</label>
                <input 
                  type="date" 
                  required
                  className="w-full bg-slate-950/60 border border-white/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-indigo-500 transition text-gray-300"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>

              <button 
                type="submit" 
                className="w-full mt-2 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-semibold py-3.5 px-4 rounded-xl shadow-lg shadow-indigo-500/20 hover:scale-[1.01] active:scale-[0.99] transition duration-200 text-sm"
              >
                Invoysni Yuklash
              </button>
            </form>

            {message && (
              <div className={`mt-6 p-4 rounded-xl text-center text-sm font-medium ${
                isSuccess 
                  ? 'bg-emerald-950/40 border border-emerald-500/20 text-emerald-300' 
                  : 'bg-rose-950/40 border border-rose-500/20 text-rose-300'
              }`}>
                {message}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}