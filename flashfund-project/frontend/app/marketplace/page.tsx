'use client';
import { useState, useEffect } from 'react';
import axios from 'axios';
import { ethers } from 'ethers';
import { CONTRACT_ADDRESS, CONTRACT_ABI } from '../../constants';

interface Invoice {
  id: string;
  sme_id: string;
  debtor_name: string;
  total_amount: string;
  maturity_date: string;
  status: string;
  business_wallet: string;
  company_name: string;
}

// Exchange rate: 1 ETH = $2,500 USD
const ETH_RATE = 2500;

export default function Marketplace() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [blockchainStates, setBlockchainStates] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [investAmounts, setInvestAmounts] = useState<Record<string, string>>({});
  const [actionLoading, setActionLoading] = useState<Record<string, boolean>>({});

  // UUID to BigInt helper
  const uuidToBigInt = (uuidStr: string) => {
    const hex = uuidStr.replace(/-/g, '');
    return BigInt('0x' + hex);
  };

  // MetaMask hamyonini ulash
  const connectWallet = async () => {
    if (typeof window !== 'undefined' && typeof (window as any).ethereum !== 'undefined') {
      try {
        const provider = new ethers.BrowserProvider((window as any).ethereum);
        const signer = await provider.getSigner();
        const address = await signer.getAddress();
        setWalletAddress(address);

        // Admin ekanini tekshirish (Hardhat Account #0)
        if (address.toLowerCase() === '0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266'.toLowerCase()) {
          setIsAdmin(true);
        } else {
          setIsAdmin(false);
        }
      } catch (err) {
        console.error("Hamyonga ulanish bekor qilindi:", err);
      }
    } else {
      alert('Iltimos, MetaMask kengaytmasini o‘rnating!');
    }
  };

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

  // Invoyslarni yuklash
  const fetchInvoices = async () => {
    try {
      setLoading(true);
      const response = await axios.get('http://localhost:3001/api/invoices');
      const loadedInvoices = response.data.invoices;
      setInvoices(loadedInvoices);

      // Har bir invoysning blokcheyndagi holatini tekshirish
      if (typeof window !== 'undefined' && typeof (window as any).ethereum !== 'undefined') {
        const provider = new ethers.BrowserProvider((window as any).ethereum);
        const contract = new ethers.Contract(CONTRACT_ADDRESS, CONTRACT_ABI, provider);
        const states: Record<string, any> = {};

        for (const invoice of loadedInvoices) {
          if (invoice.status !== 'PENDING') {
            try {
              const contractInvoiceId = uuidToBigInt(invoice.id);
              const data = await contract.invoices(contractInvoiceId);
              
              // data = [id, amount, fundedAmount, maturityDate, status, business]
              states[invoice.id] = {
                id: data[0].toString(),
                amount: ethers.formatEther(data[1]),
                fundedAmount: ethers.formatEther(data[2]),
                maturityDate: new Date(Number(data[3]) * 1000).toLocaleDateString(),
                status: Number(data[4]), // 0: PENDING, 1: FUNDING_OPEN, 2: FUNDED, 3: REPAID
                business: data[5]
              };
            } catch (err) {
              console.error(`Invoys (${invoice.id}) blokcheyn ma'lumotlarini o'qishda xato:`, err);
            }
          }
        }
        setBlockchainStates(states);
      }
      setLoading(false);
    } catch (err) {
      setError("Ma'lumotlarni yuklashda xatolik. Backend ishlayotganini tekshiring.");
      setLoading(false);
    }
  };

  // Avtomatik ulangan hamyonni tekshirish
  useEffect(() => {
    const init = async () => {
      if (typeof window !== 'undefined' && typeof (window as any).ethereum !== 'undefined') {
        const provider = new ethers.BrowserProvider((window as any).ethereum);
        const accounts = await provider.listAccounts();
        if (accounts.length > 0) {
          const address = await accounts[0].getAddress();
          setWalletAddress(address);
          if (address.toLowerCase() === '0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266'.toLowerCase()) {
            setIsAdmin(true);
          }
        }
      }
      await fetchInvoices();
    };
    init();
    
    // Hamyon o'zgarganda sahifani yangilash
    if (typeof window !== 'undefined' && (window as any).ethereum) {
      (window as any).ethereum.on('accountsChanged', () => {
        window.location.reload();
      });
    }
  }, []);

  // Admin tomonidan invoysni blokcheynga yuklash (Approve)
  const handleApprove = async (invoice: Invoice) => {
    if (!walletAddress) {
      alert("Iltimos, avval hamyoningizni ulang!");
      return;
    }
    
    setActionLoading(prev => ({ ...prev, [invoice.id]: true }));
    try {
      const provider = new ethers.BrowserProvider((window as any).ethereum);
      const signer = await provider.getSigner();
      const contract = new ethers.Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);

      // Invoys qiymatini ETH ga o'tkazish
      const ethAmount = parseFloat(invoice.total_amount) / ETH_RATE;
      const weiAmount = ethers.parseEther(ethAmount.toString());

      // Muddati timestampda
      const maturityTimestamp = Math.floor(new Date(invoice.maturity_date).getTime() / 1000);

      // UUID ni BigInt qilamiz
      const contractInvoiceId = uuidToBigInt(invoice.id);

      // Blokcheyn tranzaksiyasi
      const tx = await contract.createInvoice(
        contractInvoiceId,
        weiAmount,
        maturityTimestamp,
        invoice.business_wallet
      );
      
      await tx.wait(); // Tranzaksiya tasdiqlanishini kutish

      // Backend statusini yangilash
      await axios.put(`http://localhost:3001/api/invoices/${invoice.id}/status`, {
        status: 'FUNDING_OPEN'
      });

      alert("✅ Invoys muvaffaqiyatli blokcheynda yaratildi va sotuvga chiqarildi!");
      await fetchInvoices();
    } catch (err: any) {
      console.error(err);
      alert(`❌ Xatolik yuz berdi: ${err.reason || err.message}`);
    } finally {
      setActionLoading(prev => ({ ...prev, [invoice.id]: false }));
    }
  };

  // Investor tomonidan sarmoya kiritish (Invest)
  const handleInvest = async (invoice: Invoice) => {
    if (!walletAddress) {
      alert("Iltimos, avval hamyoningizni ulang!");
      return;
    }

    const investAmountUSD = investAmounts[invoice.id];
    if (!investAmountUSD || parseFloat(investAmountUSD) <= 0) {
      alert("Iltimos, to'g'ri summa kiriting!");
      return;
    }

    setActionLoading(prev => ({ ...prev, [invoice.id]: true }));
    try {
      const provider = new ethers.BrowserProvider((window as any).ethereum);
      const signer = await provider.getSigner();
      const contract = new ethers.Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);

      const contractInvoiceId = uuidToBigInt(invoice.id);

      // USD summani ETH ga o'tkazish va jo'natish
      const ethAmount = parseFloat(investAmountUSD) / ETH_RATE;
      const weiAmount = ethers.parseEther(ethAmount.toFixed(6));

      // Blokcheynda pul kiritish (msg.value orqali payable fundInvoice chaqiriladi)
      const tx = await contract.fundInvoice(contractInvoiceId, {
        value: weiAmount
      });

      await tx.wait();

      // Backendga tranzaksiyani saqlash so'rovi
      await axios.post('http://localhost:3001/api/transactions', {
        invoice_id: invoice.id,
        investor_wallet: walletAddress,
        amount: parseFloat(investAmountUSD),
        type: 'INVEST'
      });

      // Kontraktdagi joriy holatni o'qib, to'liq yig'ilgan bo'lsa statusni FUNDED qilish
      const data = await contract.invoices(contractInvoiceId);
      const fundedWei = data[2];
      const totalWei = data[1];

      if (fundedWei >= totalWei) {
        // Agar to'liq moliyalangan bo'lsa, backend statusini yangilaymiz
        await axios.put(`http://localhost:3001/api/invoices/${invoice.id}/status`, {
          status: 'FUNDED'
        });
      }

      alert("🎉 Sarmoyangiz muvaffaqiyatli qabul qilindi!");
      setInvestAmounts(prev => ({ ...prev, [invoice.id]: '' }));
      await fetchInvoices();
    } catch (err: any) {
      console.error(err);
      alert(`❌ Sarmoya kiritishda xato: ${err.reason || err.message}`);
    } finally {
      setActionLoading(prev => ({ ...prev, [invoice.id]: false }));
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
            <a href="/" className="text-sm font-semibold text-gray-400 hover:text-white transition pb-1">SME Kabineti</a>
            <a href="/marketplace" className="text-sm font-semibold text-indigo-400 border-b-2 border-indigo-500 pb-1">Marketplace</a>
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
              className={`px-5 py-2 rounded-xl font-semibold text-xs transition duration-300 flex items-center space-x-2 border shadow-lg ${
                walletAddress 
                  ? 'bg-emerald-950/40 text-emerald-400 border-emerald-500/30 hover:bg-emerald-900/40' 
                  : 'bg-gradient-to-r from-orange-500 to-amber-600 hover:from-orange-400 hover:to-amber-500 text-white border-transparent'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${walletAddress ? 'bg-emerald-400 animate-pulse' : 'bg-amber-300'}`}></span>
              <span>
                {walletAddress 
                  ? `Ulangan: ${walletAddress.slice(0, 6)}...${walletAddress.slice(-4)}` 
                  : 'MetaMask Ulanishi'}
              </span>
            </button>
          </div>
        </div>
      </nav>

      {/* Asosiy Qism */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-6 md:p-12">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-10 gap-4">
          <div>
            <h1 className="text-4xl font-extrabold text-white tracking-tight">Marketplace</h1>
            <p className="text-gray-400 text-sm mt-1">Tasdiqlangan invoyslarni qisman yoki to'liq sotib olib, muddatida foyda bilan qaytarib oling.</p>
          </div>
          
          {isAdmin && (
            <div className="px-4 py-2 bg-indigo-950/50 border border-indigo-500/30 rounded-xl text-xs font-semibold text-indigo-300 flex items-center space-x-2 animate-pulse">
              🛡️ Admin Rejasi (Kontrakt Egasi)
            </div>
          )}
        </div>

        {loading && <p className="text-gray-400 text-center py-10">Ma'lumotlar yuklanmoqda...</p>}
        {error && <p className="text-rose-400 text-center py-10">{error}</p>}

        {!loading && !error && invoices.length === 0 && (
          <div className="text-center py-20 bg-white/5 border border-white/5 rounded-2xl p-8">
            <p className="text-gray-400 text-lg">Hozircha marketplace-da hech qanday invoys yuklanmagan.</p>
            <a href="/" className="mt-4 inline-block bg-indigo-600 hover:bg-indigo-500 text-white px-6 py-2.5 rounded-xl font-medium transition text-sm">
              Birinchi bo'lib Invoys Yuklash
            </a>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {invoices.map((invoice) => {
            const contractState = blockchainStates[invoice.id];
            const isPending = invoice.status === 'PENDING';
            const isFunded = invoice.status === 'FUNDED';
            
            // Invoys qiymatlari (USD va ETH)
            const usdTotal = parseFloat(invoice.total_amount);
            const ethTotal = usdTotal / ETH_RATE;

            // Blokcheyn ma'lumotlari bo'yicha yig'ilgan summa
            const ethFunded = contractState ? parseFloat(contractState.fundedAmount) : 0;
            const usdFunded = ethFunded * ETH_RATE;
            const percent = ethTotal > 0 ? Math.min(100, Math.round((ethFunded / ethTotal) * 100)) : 0;

            return (
              <div 
                key={invoice.id} 
                className="backdrop-blur-lg bg-white/5 border border-white/10 rounded-2xl p-6 flex flex-col justify-between shadow-lg hover:shadow-[0_0_30px_rgba(99,102,241,0.15)] hover:border-indigo-500/30 transition duration-300 relative overflow-hidden"
              >
                {/* Holat tegi */}
                <div className="absolute top-4 right-4">
                  {isPending && (
                    <span className="bg-amber-500/10 text-amber-400 border border-amber-500/20 text-xs px-2.5 py-1 rounded-lg font-semibold uppercase tracking-wider">
                      Tasdiqlanmoqda (Pending)
                    </span>
                  )}
                  {invoice.status === 'FUNDING_OPEN' && (
                    <span className="bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 text-xs px-2.5 py-1 rounded-lg font-semibold uppercase tracking-wider">
                      Sarmoyaga Ochiq
                    </span>
                  )}
                  {isFunded && (
                    <span className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-xs px-2.5 py-1 rounded-lg font-semibold uppercase tracking-wider">
                      Moliyalashtirildi
                    </span>
                  )}
                </div>

                <div className="mb-6 mt-2">
                  <h3 className="font-bold text-lg text-white mb-1">{invoice.debtor_name}</h3>
                  <p className="text-xs text-gray-400">Biznes: <span className="text-indigo-300 font-semibold">{invoice.company_name}</span></p>
                  <p className="text-[10px] text-gray-500 mt-1 truncate">Wallet: {invoice.business_wallet}</p>
                </div>

                {/* Progress ko'rsatkichi (faqat blokcheyndagi invoyslar uchun) */}
                {!isPending && (
                  <div className="mb-6">
                    <div className="flex justify-between text-xs mb-1.5 font-semibold text-gray-300">
                      <span>Sarmoya To'planishi:</span>
                      <span className="text-indigo-400">{percent}% ({ethFunded.toFixed(2)} / {ethTotal.toFixed(2)} ETH)</span>
                    </div>
                    <div className="w-full bg-slate-950/60 rounded-full h-2 overflow-hidden border border-white/5">
                      <div 
                        className="bg-gradient-to-r from-indigo-500 to-violet-600 h-full rounded-full transition-all duration-500"
                        style={{ width: `${percent}%` }}
                      ></div>
                    </div>
                  </div>
                )}

                <div className="space-y-2.5 text-sm mb-6 bg-slate-950/40 p-4 rounded-xl border border-white/5">
                  <div className="flex justify-between">
                    <span className="text-gray-400">Umumiy Summa:</span>
                    <span className="font-bold text-white">${usdTotal.toLocaleString()} (~{ethTotal.toFixed(2)} ETH)</span>
                  </div>
                  {!isPending && (
                    <div className="flex justify-between">
                      <span className="text-gray-400">Yig'ilgan Pul:</span>
                      <span className="font-bold text-emerald-400">${usdFunded.toLocaleString()}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-gray-400">To'lov Muddati:</span>
                    <span className="font-semibold text-indigo-300">
                      {new Date(invoice.maturity_date).toLocaleDateString()}
                    </span>
                  </div>
                </div>

                {/* Tugmalar bo'limi */}
                <div className="mt-auto">
                  {isPending ? (
                    isAdmin ? (
                      <button 
                        onClick={() => handleApprove(invoice)}
                        disabled={actionLoading[invoice.id]}
                        className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-semibold py-3 px-4 rounded-xl transition duration-200 text-sm shadow-lg shadow-indigo-500/20 active:scale-[0.98]"
                      >
                        {actionLoading[invoice.id] ? "Yuklanmoqda..." : "Tasdiqlash va Blokcheynga Yuklash"}
                      </button>
                    ) : (
                      <div className="w-full text-center py-2.5 bg-white/5 border border-white/5 rounded-xl text-xs text-gray-500 font-semibold">
                        ⏳ Admin tasdiqlashi kutilmoqda
                      </div>
                    )
                  ) : invoice.status === 'FUNDING_OPEN' ? (
                    <div className="space-y-3">
                      <div className="flex gap-2">
                        <div className="relative flex-1">
                          <span className="absolute left-3 top-2.5 text-gray-500 text-xs">$</span>
                          <input 
                            type="number" 
                            placeholder="Sarmoya summasi" 
                            className="w-full bg-slate-950/60 border border-white/10 rounded-xl pl-6 pr-3 py-2 text-xs focus:outline-none focus:border-indigo-500 text-white"
                            value={investAmounts[invoice.id] || ''}
                            onChange={(e) => setInvestAmounts(prev => ({ ...prev, [invoice.id]: e.target.value }))}
                          />
                        </div>
                        <button 
                          onClick={() => handleInvest(invoice)}
                          disabled={actionLoading[invoice.id]}
                          className="bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-semibold px-4 py-2 rounded-xl text-xs transition duration-200 active:scale-[0.97]"
                        >
                          {actionLoading[invoice.id] ? "Sarmoya..." : "Sarmoya Kiritish"}
                        </button>
                      </div>
                      <p className="text-[10px] text-gray-500 text-center">Kurs: 1 ETH = ${ETH_RATE} USD</p>
                    </div>
                  ) : (
                    <div className="w-full text-center py-2.5 bg-emerald-950/30 border border-emerald-500/20 rounded-xl text-xs text-emerald-400 font-semibold">
                      🎉 Moliyalashtirish muvaffaqiyatli yakunlandi
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}