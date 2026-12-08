import React, { useState, useEffect, useMemo } from 'react';
import { LayoutDashboard, Target, TrendingDown, Clock, X, Briefcase, Play, RotateCcw, DollarSign, Coins, TrendingUp, BarChart3, BookOpen, ExternalLink, AlertTriangle, CheckSquare, Sparkles } from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from 'recharts';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface TimingData {
  symbol: string;
  group: string;
  targetWeight: number;
  groupTargetWeight: number;
  actualWeight: number;
  shares: number;
  avgPrice: number;
  marketValue: number;
  unrealizedPL: number;
  unrealizedPLPct: number;
  price: number;
  targetPrice: number;
  targetPriceMax: number;
  drawdown3m: number;
  targetDd: number;
  targetMin: number;
  targetMax: number;
  rsi: number | null;
  rsiThreshold: number;
  ema50: number | null;
  ema100: number | null;
  signal: string;
  lastUpdate: string;
}

interface ApiResponse {
  summary: {
    totalStockValue: number;
    cashUSD: number;
    totalMarketValue: number;
    cashWeight: number;
    exchangeRate: number;
    lastUpdate: string;
  };
  stocks: TimingData[];
}

interface ParsedSections {
  title: string;
  content: string;
}

const COLORS = [
  '#00d2ff', '#00ff88', '#58a6ff', '#bc8cff', '#d29922', 
  '#ffa657', '#ff7b72', '#a5d6ff', '#aff5b4', '#e2c5ff',
  '#2ecc71', '#3498db', '#e74c3c', '#f1c40f'
];

const parseReportToSections = (markdown: string): ParsedSections[] => {
  const sections: ParsedSections[] = [];
  const lines = markdown.split('\n');
  let currentTitle = 'Overview';
  let currentContent: string[] = [];

  for (const line of lines) {
    if (line.startsWith('## ')) {
      // Save previous section
      if (currentContent.length > 0 || currentTitle === 'Overview') {
        sections.push({ 
          title: currentTitle, 
          content: currentContent.join('\n').trim() 
        });
      }
      let extractedTitle = line.replace('## ', '').trim();
      extractedTitle = extractedTitle.replace(/^\d+\.\s*/, ''); // Strip leading numbering
      currentTitle = extractedTitle;
      currentContent = [];
    } else {
      currentContent.push(line);
    }
  }
  if (currentContent.length > 0) {
    sections.push({ title: currentTitle, content: currentContent.join('\n').trim() });
  }

  // Filter out empty overview if there are other sections
  if (sections.length > 1 && sections[0].title === 'Overview' && !sections[0].content) {
    sections.shift();
  }
  return sections;
};

const App: React.FC = () => {
  const [data, setData] = useState<TimingData[]>([]);
  const [summary, setSummary] = useState<ApiResponse['summary'] | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null);
  const [reportContent, setReportContent] = useState<string | null>(null);
  const [showPrinciples, setShowPrinciples] = useState(false);
  const [principlesContent, setPrinciplesContent] = useState<string | null>(null);

  // Modal Tab State
  const [activeTab, setActiveTab] = useState<string>('Overview');

  // Sorting State
  const [sortBy, setSortBy] = useState<'group' | 'signal' | 'symbol' | 'ema_dist'>('group');

  // Currency State
  const [currency, setCurrency] = useState<'USD' | 'THB'>('USD');

  // Simulation State
  const [simSymbol, setSimSymbol] = useState<string>('');
  const [simAmount, setSimAmount] = useState<number>(0);
  const [isSimulating, setIsSimulating] = useState(false);
  const [simMode, setSimMode] = useState<'BUY' | 'SELL'>('BUY');

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      const response = await fetch('/api/timing');
      const result: ApiResponse = await response.json();
      setData(result.stocks);
      setSummary(result.summary);
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  };

  const openReport = async (symbol: string) => {
    setSelectedSymbol(symbol);
    setReportContent(null);
    setActiveTab('Overview');
    try {
      const response = await fetch(`/api/report/${symbol}`);
      const result = await response.json();
      setReportContent(result.content);
      
      const parsed = parseReportToSections(result.content);
      if (parsed.length > 0) {
        setActiveTab(parsed[0].title);
      }
    } catch (error) {
      setReportContent("Error loading report.");
    }
  };

  const openPrinciples = async () => {
    setShowPrinciples(true);
    if (!principlesContent) {
        try {
          const response = await fetch(`/api/principles`);
          const result = await response.json();
          setPrinciplesContent(result.content);
        } catch (error) {
          setPrinciplesContent("Error loading principles.");
        }
    }
  };

  const formatMoney = (val: number, isUsdSource: boolean = true) => {
    const rate = summary?.exchangeRate || 35.0;
    if (currency === 'THB') {
      const converted = isUsdSource ? val * rate : val;
      return `฿${converted.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    const converted = isUsdSource ? val : val / rate;
    return `$${converted.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  // Simulation Logic
  const rate = summary?.exchangeRate || 35.0;
  const simAmountUsd = currency === 'THB' ? simAmount / rate : simAmount;
  
  // Calculate simulated cash balance
  const simulatedCashUsd = useMemo(() => {
    if (!summary) return 0;
    if (!isSimulating || !simSymbol) return summary.cashUSD;
    
    const targetStock = data.find(s => s.symbol === simSymbol);
    if (!targetStock) return summary.cashUSD;
    
    if (simMode === 'BUY') {
      const actualBuyUsd = Math.min(simAmountUsd, summary.cashUSD);
      return summary.cashUSD - actualBuyUsd;
    } else {
      const actualSellUsd = Math.min(simAmountUsd, targetStock.marketValue);
      return summary.cashUSD + actualSellUsd;
    }
  }, [summary, isSimulating, simSymbol, simAmountUsd, simMode, data]);

  const simulatedTotalValueUsd = summary ? summary.totalMarketValue : 0;

  const simulatedStocks = useMemo(() => {
    return data.map(stock => {
      if (!isSimulating || stock.symbol !== simSymbol) {
        const newWeight = simulatedTotalValueUsd > 0 ? (stock.marketValue / simulatedTotalValueUsd * 100) : 0;
        return { ...stock, actualWeight: Number(newWeight.toFixed(2)) };
      }

      let actualEffectUsd = 0;
      if (simMode === 'BUY') {
        actualEffectUsd = Math.min(simAmountUsd, summary?.cashUSD || 0);
      } else {
        actualEffectUsd = -Math.min(simAmountUsd, stock.marketValue);
      }

      const additionalShares = actualEffectUsd / stock.price;
      const newTotalShares = Math.max(0, stock.shares + additionalShares);
      const newMarketValueUsd = Math.max(0, stock.marketValue + actualEffectUsd);
      
      let newAvgPriceUsd = stock.avgPrice;
      if (simMode === 'BUY' && newTotalShares > 0 && actualEffectUsd > 0) {
        newAvgPriceUsd = ((stock.shares * stock.avgPrice) + actualEffectUsd) / newTotalShares;
      }

      const newWeight = simulatedTotalValueUsd > 0 ? (newMarketValueUsd / simulatedTotalValueUsd * 100) : 0;
      const newPLPct = newAvgPriceUsd > 0 ? ((stock.price - newAvgPriceUsd) / newAvgPriceUsd * 100) : 0;

      return {
        ...stock,
        shares: Number(newTotalShares.toFixed(4)),
        avgPrice: Number(newAvgPriceUsd.toFixed(2)),
        marketValue: Number(newMarketValueUsd.toFixed(2)),
        actualWeight: Number(newWeight.toFixed(2)),
        unrealizedPLPct: Number(newPLPct.toFixed(2)),
        unrealizedPL: Number((newMarketValueUsd - (newTotalShares * newAvgPriceUsd)).toFixed(2))
      };
    });
  }, [data, isSimulating, simSymbol, simAmountUsd, simMode, simulatedTotalValueUsd, summary]);

  const simulatedStockValueUsd = useMemo(() => {
    return simulatedStocks.reduce((sum, s) => sum + s.marketValue, 0);
  }, [simulatedStocks]);

  const sortedStocks = useMemo(() => {
    let sorted = [...simulatedStocks];
    if (sortBy === 'symbol') {
      sorted.sort((a, b) => a.symbol.localeCompare(b.symbol));
    } else if (sortBy === 'signal') {
      const priority: Record<string, number> = {
        '💎 STRONG BUY': 0,
        '🎯 BUY ZONE': 1,
        'Watch': 2,
        'Wait': 3,
        'Take Profit': 4
      };
      sorted.sort((a, b) => (priority[a.signal] ?? 99) - (priority[b.signal] ?? 99));
    } else if (sortBy === 'group') {
        const groupPriority: Record<string, number> = {
            "Foundation": 0,
            "Hyper-Growth": 1,
            "Soon": 2,
            "Future": 3
        };
        sorted.sort((a, b) => {
            const groupDiff = (groupPriority[a.group] ?? 99) - (groupPriority[b.group] ?? 99);
            if (groupDiff !== 0) return groupDiff;
            return a.symbol.localeCompare(b.symbol);
        });
    } else if (sortBy === 'ema_dist') {
        sorted.sort((a, b) => {
            const getScore = (s: TimingData) => {
                if (!s.ema50) return 999;
                return (s.price - s.ema50) / s.ema50;
            };
            return getScore(a) - getScore(b);
        });
    }
    return sorted;
  }, [simulatedStocks, sortBy]);

  // Rebalancing Recommendations logic
  const rebalancingRecommendations = useMemo(() => {
    if (!summary) return [];
    return simulatedStocks
      .map(stock => {
        const deviation = stock.actualWeight - stock.targetWeight;
        const rebalanceGapUsd = (stock.targetWeight - stock.actualWeight) / 100 * simulatedTotalValueUsd;
        
        let priorityScore = 0;
        if (stock.signal === '💎 STRONG BUY') priorityScore = 4;
        else if (stock.signal === '🎯 BUY ZONE') priorityScore = 3;
        else if (stock.signal === 'Watch') priorityScore = 1.5;
        else if (stock.signal === 'Take Profit') priorityScore = -2;
        
        if (deviation < 0) {
          priorityScore += Math.abs(deviation) * 1.5;
        }

        return {
          stock,
          deviation,
          rebalanceGapUsd,
          priorityScore
        };
      })
      .filter(item => item.deviation < -0.1) // Underweight
      .sort((a, b) => b.priorityScore - a.priorityScore);
  }, [simulatedStocks, summary, simulatedTotalValueUsd]);

  // Chart Data
  const stockChartData = useMemo(() => {
    const stocksPart = simulatedStocks
      .filter(s => s.marketValue > 0)
      .map(s => ({ name: s.symbol, value: s.marketValue }));
    
    if (simulatedCashUsd > 0) {
      stocksPart.push({ name: 'Cash Reserve', value: simulatedCashUsd });
    }
    return stocksPart;
  }, [simulatedStocks, simulatedCashUsd]);

  const groupChartData = useMemo(() => {
    const groups: Record<string, number> = {};
    simulatedStocks.forEach(s => {
      groups[s.group] = (groups[s.group] || 0) + s.marketValue;
    });
    if (simulatedCashUsd > 0) {
      groups['Cash'] = simulatedCashUsd;
    }
    return Object.keys(groups).map(name => ({ name, value: groups[name] }));
  }, [simulatedStocks, simulatedCashUsd]);

  const reportTabs = useMemo(() => {
    if (!reportContent) return [];
    return parseReportToSections(reportContent);
  }, [reportContent]);

  const getDrawdownProgressInfo = (dd: number, targetMin: number, targetMax: number) => {
    const scaleMax = -50.0; // scale from 0 to -50%
    const currentPercent = Math.min(100, Math.max(0, (dd / scaleMax) * 100));
    
    // Drawdown values are negative numbers (e.g. targetMin = -5, targetMax = -10)
    const zoneLeft = Math.min(100, Math.max(0, (targetMin / scaleMax) * 100));
    const zoneRight = Math.min(100, Math.max(0, (targetMax / scaleMax) * 100));
    
    const zoneWidth = Math.abs(zoneRight - zoneLeft);
    const inZone = dd <= targetMin && dd >= targetMax;
    
    return {
      currentPercent,
      zoneLeft: Math.min(zoneLeft, zoneRight),
      zoneWidth,
      inZone
    };
  };

  const groups = ["Foundation", "Hyper-Growth", "Soon", "Future"];

  const renderStockCard = (stock: TimingData) => {
    const isBuyZone = stock.signal === '🎯 BUY ZONE' || stock.signal === '💎 STRONG BUY';
    const ddInfo = getDrawdownProgressInfo(stock.drawdown3m, stock.targetMin, stock.targetMax);
    
    return (
      <div 
        key={stock.symbol} 
        className={`card ${isBuyZone ? 'buy-zone' : ''}`}
        onClick={() => openReport(stock.symbol)}
        style={{ 
          cursor: 'pointer',
          borderColor: isSimulating && stock.symbol === simSymbol ? (simMode === 'BUY' ? 'var(--accent-green)' : 'var(--accent-red)') : undefined,
          boxShadow: isSimulating && stock.symbol === simSymbol ? `0 0 20px ${simMode === 'BUY' ? 'rgba(63, 185, 80, 0.2)' : 'rgba(248, 81, 73, 0.2)'}` : undefined,
          transform: isSimulating && stock.symbol === simSymbol ? 'scale(1.02)' : undefined
        }}
      >
        <div className="card-header">
          <div>
            <div className="symbol">{stock.symbol}</div>
            <div style={{fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.25rem'}}>{stock.group}</div>
            <div className="price">{formatMoney(stock.price)}</div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.5rem' }}>
            <span className={`badge ${
                stock.signal.includes('BUY') ? 'badge-buy' : 
                stock.signal === 'Watch' ? 'badge-watch' :
                stock.signal === 'Take Profit' ? 'badge-sell' : 'badge-wait'
            }`}>
              {stock.signal}
            </span>
            <button 
              onClick={(e) => {
                e.stopPropagation();
                window.open(`https://www.tradingview.com/chart/?symbol=${stock.symbol}`, '_blank');
              }}
              className="chart-link-btn"
              style={{
                background: 'var(--bg-hover)',
                border: '1px solid var(--border)',
                color: 'var(--accent-blue)',
                padding: '0.25rem 0.5rem',
                borderRadius: '4px',
                fontSize: '0.7rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.25rem',
                cursor: 'pointer'
              }}
            >
              <ExternalLink size={12} />
              Chart
            </button>
          </div>
        </div>

        {/* Portfolio Holding Info */}
        {stock.shares > 0 ? (
          <div style={{ 
            padding: '0.75rem', 
            background: isSimulating && stock.symbol === simSymbol ? (simMode === 'BUY' ? 'rgba(63, 185, 80, 0.1)' : 'rgba(248, 81, 73, 0.1)') : 'rgba(0,0,0,0.2)', 
            borderRadius: '8px', 
            marginBottom: '1rem', 
            border: `1px dashed ${isSimulating && stock.symbol === simSymbol ? (simMode === 'BUY' ? 'var(--accent-green)' : 'var(--accent-red)') : 'var(--border)'}`
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
              <span style={{ color: 'var(--text-muted)' }}>{stock.shares} @ {formatMoney(stock.avgPrice)}</span>
              <span style={{ color: stock.unrealizedPL >= 0 ? 'var(--accent-green)' : 'var(--accent-red)' }}>
                {stock.unrealizedPL >= 0 ? '+' : ''}{formatMoney(stock.unrealizedPL)} ({stock.unrealizedPLPct}%)
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem', marginTop: '0.25rem', fontWeight: 'bold' }}>
              <span>Alloc: {stock.actualWeight}%</span>
              <span style={{ color: stock.actualWeight < stock.targetWeight ? 'var(--accent-yellow)' : 'var(--text-muted)' }}>
                {stock.actualWeight < stock.targetWeight ? `Under Target (${stock.targetWeight}%)` : `Target Reached (${stock.targetWeight}%)`}
              </span>
            </div>
          </div>
        ) : (
          <div style={{ padding: '0.75rem', background: 'rgba(255,255,255,0.02)', borderRadius: '8px', marginBottom: '1rem', border: '1px solid var(--border)', textAlign: 'center', fontSize: '0.85rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
            No position (Target Alloc: {stock.targetWeight}%)
          </div>
        )}

        <div className="stats-grid">
          <div className="stat-item">
            <span className="stat-label">Drawdown (3M)</span>
            <span className="stat-value" style={{ color: ddInfo.inZone ? 'var(--accent-green)' : 'white' }}>
              {stock.drawdown3m}%
            </span>
          </div>
          <div className="stat-item">
            <span className="stat-label">RSI (14)</span>
            <span className="stat-value" style={{ 
              color: stock.rsi && stock.rsi < stock.rsiThreshold ? 'var(--neon-green)' : stock.rsi && stock.rsi > 70 ? 'var(--accent-red)' : 'white',
              fontWeight: stock.rsi && stock.rsi < stock.rsiThreshold ? 'bold' : 'normal'
            }}>
              {stock.rsi || 'N/A'} {stock.rsi && stock.rsi < stock.rsiThreshold ? '🔥' : ''}
            </span>
          </div>
          <div className="stat-item">
            <span className="stat-label">Drop Zone DD</span>
            <span className="stat-value" style={{ fontSize: '0.8rem' }}>{stock.targetMin}% to {stock.targetMax}%</span>
          </div>
          <div className="stat-item">
            <span className="stat-label">Drop Zone Prices</span>
            <span className="stat-value" style={{ fontSize: '0.8rem', color: 'var(--accent-yellow)' }}>
              {formatMoney(stock.targetPrice)} - {formatMoney(stock.targetPriceMax)}
            </span>
          </div>
          <div className="stat-item">
            <span className="stat-label">EMA 50 (W)</span>
            <span className="stat-value" style={{ color: stock.price < (stock.ema50 || 0) ? 'var(--accent-green)' : 'white' }}>
              {stock.ema50 ? formatMoney(stock.ema50) : 'N/A'}
            </span>
          </div>
          <div className="stat-item">
            <span className="stat-label">EMA 100 (W)</span>
            <span className="stat-value" style={{ color: stock.price < (stock.ema100 || 0) ? 'var(--accent-green)' : 'white' }}>
              {stock.ema100 ? formatMoney(stock.ema100) : 'N/A'}
            </span>
          </div>
        </div>

        {/* Drop Zone Radar progress container */}
        <div className="progress-container" style={{ position: 'relative', height: '8px', backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: '4px', marginTop: '1rem', overflow: 'hidden' }}>
          {/* Shaded Drop Zone */}
          <div 
            style={{
              position: 'absolute',
              left: `${ddInfo.zoneLeft}%`,
              width: `${ddInfo.zoneWidth}%`,
              height: '100%',
              backgroundColor: ddInfo.inZone ? 'rgba(0, 255, 136, 0.25)' : 'rgba(210, 153, 34, 0.12)',
              borderLeft: '1px dashed var(--accent-yellow)',
              borderRight: '1px dashed var(--accent-yellow)',
            }}
          />
          {/* Drawdown Indicator line */}
          <div 
            style={{
              position: 'absolute',
              left: `${ddInfo.currentPercent}%`,
              width: '4px',
              height: '100%',
              backgroundColor: ddInfo.inZone ? 'var(--neon-green)' : 'var(--accent-blue)',
              boxShadow: ddInfo.inZone ? '0 0 8px var(--neon-green)' : 'none',
              transform: 'translateX(-2px)',
              zIndex: 2
            }}
          />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
          <span>0%</span>
          <span style={{ color: ddInfo.inZone ? 'var(--neon-green)' : 'var(--text-muted)' }}>
            {ddInfo.inZone ? '🎯 IN DROP ZONE' : 'WAITING'}
          </span>
          <span>-50%</span>
        </div>
      </div>
    );
  };

  return (
    <div className="app-container">
      <header>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h1>4 Pillars Dashboard</h1>
            <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem', marginTop: '0.5rem' }}>
                {summary && (
                    <div style={{ color: 'var(--text-muted)', fontSize: '1.1rem' }}>
                        Portfolio Total Value (NAV): <span style={{ color: isSimulating ? 'var(--neon-blue)' : 'var(--accent-blue)', fontWeight: 'bold' }}>
                            {formatMoney(simulatedTotalValueUsd)}
                            {isSimulating && <span style={{fontSize: '0.8rem', marginLeft: '0.4rem'}}>(Sim)</span>}
                        </span>
                    </div>
                )}
                <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem', borderLeft: '1px solid var(--border)', paddingLeft: '1.5rem' }}>
                    Rate: <span style={{color: 'white'}}>$1 = ฿{summary?.exchangeRate || '...'}</span>
                </div>
            </div>
          </div>
          
          <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
            {/* Sorting Toggle */}
            <div style={{ 
                background: 'var(--bg-card)', 
                border: '1px solid var(--border)', 
                borderRadius: '8px', 
                padding: '2px', 
                display: 'flex',
                marginRight: '0.5rem'
            }}>
                <button 
                    onClick={() => setSortBy('group')}
                    style={{ 
                        background: sortBy === 'group' ? 'var(--accent-blue)' : 'transparent',
                        color: sortBy === 'group' ? 'white' : 'var(--text-muted)',
                        border: 'none', padding: '0.3rem 0.8rem', borderRadius: '6px', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 'bold'
                    }}
                >Category</button>
                <button 
                    onClick={() => setSortBy('signal')}
                    style={{ 
                        background: sortBy === 'signal' ? 'var(--accent-blue)' : 'transparent',
                        color: sortBy === 'signal' ? 'white' : 'var(--text-muted)',
                        border: 'none', padding: '0.3rem 0.8rem', borderRadius: '6px', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 'bold'
                    }}
                >Status</button>
                <button 
                    onClick={() => setSortBy('ema_dist')}
                    style={{ 
                        background: sortBy === 'ema_dist' ? 'var(--accent-blue)' : 'transparent',
                        color: sortBy === 'ema_dist' ? 'white' : 'var(--text-muted)',
                        border: 'none', padding: '0.3rem 0.8rem', borderRadius: '6px', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 'bold'
                    }}
                >EMA Dist</button>
            </div>

            {/* Currency Toggle */}
            <div style={{ 
                background: 'var(--bg-card)', 
                border: '1px solid var(--border)', 
                borderRadius: '20px', 
                padding: '2px', 
                display: 'flex',
                marginRight: '0.5rem'
            }}>
                <button 
                    onClick={() => setCurrency('USD')}
                    style={{ 
                        background: currency === 'USD' ? 'var(--accent-blue)' : 'transparent',
                        color: currency === 'USD' ? 'white' : 'var(--text-muted)',
                        border: 'none', padding: '0.3rem 0.8rem', borderRadius: '18px', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 'bold'
                    }}
                >USD</button>
                <button 
                    onClick={() => setCurrency('THB')}
                    style={{ 
                        background: currency === 'THB' ? 'var(--accent-blue)' : 'transparent',
                        color: currency === 'THB' ? 'white' : 'var(--text-muted)',
                        border: 'none', padding: '0.3rem 0.8rem', borderRadius: '18px', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 'bold'
                    }}
                >THB</button>
            </div>

            <button 
                onClick={() => setIsSimulating(!isSimulating)}
                style={{ 
                    background: isSimulating ? 'rgba(0, 210, 255, 0.2)' : 'transparent', 
                    border: `1px solid ${isSimulating ? 'var(--neon-blue)' : 'var(--border)'}`, 
                    color: isSimulating ? 'var(--neon-blue)' : 'white', 
                    padding: '0.5rem 1rem', 
                    borderRadius: '8px',
                    cursor: 'pointer',
                    fontWeight: 'bold',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem'
                }}
            >
                <Play size={16} />
                {isSimulating ? 'Exit Simulator' : 'Simulator'}
            </button>
            <button 
                onClick={openPrinciples} 
                style={{ 
                    background: 'var(--bg-hover)', 
                    border: '1px solid var(--border)', 
                    color: 'white', 
                    padding: '0.5rem 1rem', 
                    borderRadius: '8px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem'
                }}
            >
                <BookOpen size={16} />
                Principles
            </button>
            <button 
                onClick={fetchData} 
                style={{ 
                background: 'var(--bg-hover)', 
                border: '1px solid var(--border)', 
                color: 'white', 
                padding: '0.5rem 1rem', 
                borderRadius: '8px',
                cursor: 'pointer'
                }}
            >
                Refresh
            </button>
          </div>
        </div>
      </header>

      {loading ? (
        <div style={{ textAlign: 'center', marginTop: '4rem', fontSize: '1.2rem', color: 'var(--text-muted)' }}>
          Syncing rates & market data...
        </div>
      ) : (
        <>
          {/* Summary Panels */}
          <div className="summary-grid">
            <div className="summary-card">
              <span className="title">Net Asset Value (NAV)</span>
              <span className="value" style={{ color: 'var(--neon-blue)' }}>{formatMoney(simulatedTotalValueUsd)}</span>
              <span className="subtitle">Total portfolio allocation size</span>
            </div>
            <div className="summary-card">
              <span className="title">Equities Balance</span>
              <span className="value">{formatMoney(simulatedStockValueUsd)}</span>
              <span className="subtitle">
                Weight: {simulatedTotalValueUsd > 0 ? (simulatedStockValueUsd / simulatedTotalValueUsd * 100).toFixed(2) : 0}%
              </span>
            </div>
            <div className="summary-card" style={{ borderColor: simulatedCashUsd < 5000 ? 'var(--accent-yellow)' : 'var(--border)' }}>
              <span className="title">Cash Ammo Reserve</span>
              <span className="value" style={{ color: 'var(--neon-green)' }}>{formatMoney(simulatedCashUsd)}</span>
              <span className="subtitle">
                Liquidity: {simulatedTotalValueUsd > 0 ? (simulatedCashUsd / simulatedTotalValueUsd * 100).toFixed(2) : 0}% (Ammo)
              </span>
            </div>
          </div>

          {/* Rebalancing and Recommendations Hub */}
          <div className="rebalance-hub">
            <div className="rebalance-panel">
              <div className="rebalance-title">
                <Sparkles size={18} style={{ color: 'var(--neon-green)' }} />
                Top Rebalancing Sniper Picks (Buy Zones)
              </div>
              <div className="rebalance-list">
                {rebalancingRecommendations.length > 0 ? (
                  rebalancingRecommendations.map(({ stock, deviation, rebalanceGapUsd }) => {
                    const orderSizeUsd = simulatedCashUsd * (stock.targetWeight / 100);
                    const isStrong = stock.signal === '💎 STRONG BUY';
                    
                    return (
                      <div key={stock.symbol} className={`rebalance-item ${isStrong ? 'strong' : ''}`} onClick={() => openReport(stock.symbol)} style={{ cursor: 'pointer' }}>
                        <div className="ticker-info">
                          <span className="ticker">
                            {stock.symbol} <span style={{ fontSize: '0.75rem', fontWeight: 'normal', color: 'var(--text-muted)' }}>({stock.group})</span>
                          </span>
                          <span className="reason">
                            Status: <strong style={{ color: isStrong ? 'var(--neon-green)' : 'var(--accent-green)' }}>{stock.signal}</strong> (Drawdown: {stock.drawdown3m}%)
                          </span>
                        </div>
                        <div className="action-info">
                          <div className="buy-amt">Buy {formatMoney(orderSizeUsd)}</div>
                          <div className="weight-diff">
                            Deficit: {(Math.abs(deviation)).toFixed(2)}% | Target Rebalance: {formatMoney(rebalanceGapUsd)}
                          </div>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                    No underweight targets in Buy Zone. Ammo is fully intact.
                  </div>
                )}
              </div>
            </div>

            <div className="rebalance-panel">
              <div className="rebalance-title">
                <TrendingDown size={18} style={{ color: 'var(--accent-yellow)' }} />
                Portfolio Weight Deviations (vs. Target)
              </div>
              <div className="deviation-list">
                {simulatedStocks.map(stock => {
                  const deviation = stock.actualWeight - stock.targetWeight;
                  const isUnder = deviation < 0;
                  const percentOfTarget = stock.targetWeight > 0 ? Math.min(100, (stock.actualWeight / stock.targetWeight) * 100) : 0;
                  
                  return (
                    <div key={stock.symbol} className="deviation-row">
                      <div className="deviation-label-row">
                        <span>{stock.symbol} <span style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>({stock.actualWeight}% / {stock.targetWeight}%)</span></span>
                        <span style={{ color: isUnder ? 'var(--accent-yellow)' : 'var(--accent-green)', fontWeight: 'bold' }}>
                          {deviation >= 0 ? '+' : ''}{deviation.toFixed(2)}%
                        </span>
                      </div>
                      <div className="deviation-bar-bg">
                        <div 
                          className="deviation-bar-fill" 
                          style={{ 
                            width: `${percentOfTarget}%`,
                            backgroundColor: isUnder ? 'var(--accent-yellow)' : 'var(--accent-green)'
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Charts Section */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2rem', marginBottom: '2rem', height: '340px' }}>
            <div style={{ background: 'var(--bg-card)', padding: '1.5rem', borderRadius: '16px', border: '1px solid var(--border)' }}>
              <div style={{ fontWeight: 'bold', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Briefcase size={18} /> Asset Allocation (including Cash)
              </div>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={stockChartData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={85}
                    paddingAngle={3}
                    dataKey="value"
                    label={({ name, percent }) => `${name} ${((percent || 0) * 100).toFixed(0)}%`}
                  >
                    {stockChartData.map((entry, index) => {
                      if (entry.name === 'Cash Reserve') {
                        return <Cell key={`cell-${index}`} fill="#3fb950" />;
                      }
                      return <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />;
                    })}
                  </Pie>
                  <Tooltip 
                    contentStyle={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'white' }}
                    formatter={(value: any) => formatMoney(Number(value || 0))}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div style={{ background: 'var(--bg-card)', padding: '1.5rem', borderRadius: '16px', border: '1px solid var(--border)' }}>
              <div style={{ fontWeight: 'bold', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <BarChart3 size={18} /> 4 Pillars Allocation Balance
              </div>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={groupChartData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={85}
                    paddingAngle={3}
                    dataKey="value"
                    label={({ name, percent }) => `${name} ${((percent || 0) * 100).toFixed(0)}%`}
                  >
                    {groupChartData.map((entry, index) => {
                      if (entry.name === 'Cash') return <Cell key={`cell-${index}`} fill="#3fb950" />;
                      return <Cell key={`cell-${index}`} fill={COLORS[(index + 3) % COLORS.length]} />;
                    })}
                  </Pie>
                  <Tooltip 
                    contentStyle={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'white' }}
                    formatter={(value: any) => formatMoney(Number(value || 0))}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Simulator Controls */}
          {isSimulating && (
            <div style={{ 
                marginBottom: '2rem', 
                padding: '1.25rem', 
                background: 'rgba(0, 210, 255, 0.05)', 
                border: '1px solid var(--neon-blue)', 
                borderRadius: '12px',
                display: 'flex',
                alignItems: 'center',
                gap: '1.5rem',
                flexWrap: 'wrap'
            }}>
                <div style={{ fontWeight: 'bold', color: 'var(--neon-blue)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Target size={20} />
                    PORTFOLIO SIMULATOR:
                </div>
                
                {/* Buy/Sell Toggle */}
                <div style={{ background: 'var(--bg-main)', padding: '3px', borderRadius: '8px', border: '1px solid var(--border)', display: 'flex' }}>
                    <button 
                        onClick={() => setSimMode('BUY')}
                        style={{ background: simMode === 'BUY' ? 'var(--accent-green)' : 'transparent', border: 'none', color: 'white', padding: '0.3rem 0.8rem', borderRadius: '6px', cursor: 'pointer', fontSize: '0.75rem', fontWeight: 'bold' }}
                    >BUY</button>
                    <button 
                        onClick={() => setSimMode('SELL')}
                        style={{ background: simMode === 'SELL' ? 'var(--accent-red)' : 'transparent', border: 'none', color: 'white', padding: '0.3rem 0.8rem', borderRadius: '6px', cursor: 'pointer', fontSize: '0.75rem', fontWeight: 'bold' }}
                    >SELL</button>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>Stock:</span>
                    <select 
                        value={simSymbol} 
                        onChange={(e) => setSimSymbol(e.target.value)}
                        style={{ background: 'var(--bg-main)', border: '1px solid var(--border)', color: 'white', padding: '0.4rem', borderRadius: '4px' }}
                    >
                        <option value="">Select Ticker</option>
                        {data.map(s => <option key={s.symbol} value={s.symbol}>{s.symbol}</option>)}
                    </select>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>Amount ({currency}):</span>
                    <input 
                        type="number" 
                        value={simAmount} 
                        onChange={(e) => setSimAmount(Number(e.target.value))}
                        style={{ background: 'var(--bg-main)', border: '1px solid var(--border)', color: 'white', padding: '0.4rem', borderRadius: '4px', width: '120px' }}
                    />
                </div>
                <div style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                    Visualizing <strong>{simMode} {formatMoney(simAmount, false)}</strong> for <strong>{simSymbol || '...'}</strong>
                </div>
            </div>
          )}

          {/* Categorized Columns or List */}
          {sortBy === 'group' ? (
              groups.map(groupName => {
                  const groupData = simulatedStocks.filter(d => d.group === groupName);
                  if (groupData.length === 0) return null;
                  
                  const totalActualWeight = groupData.reduce((sum, s) => sum + s.actualWeight, 0);

                  return (
                  <div key={groupName} className="group-section">
                      <div className="group-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <LayoutDashboard size={20} />
                              {groupName}
                          </div>
                          <div style={{ fontSize: '0.9rem', color: 'var(--text-muted)', fontWeight: 'normal' }}>
                              Section Allocation: <span style={{ color: 'white', fontWeight: 'bold' }}>{totalActualWeight.toFixed(2)}%</span>
                              <span style={{ margin: '0 0.75rem', opacity: 0.3 }}>|</span>
                              Target: <span style={{ color: 'var(--accent-blue)', fontWeight: 'bold' }}>{groupData[0].groupTargetWeight}%</span>
                          </div>
                      </div>
                      <div className="grid-container">
                        {groupData.map(renderStockCard)}
                      </div>
                  </div>
                  );
              })
          ) : (
              <div className="group-section">
                  <div className="group-header">
                      <Target size={20} />
                      Sorted by {sortBy === 'signal' ? 'Status' : sortBy === 'symbol' ? 'Symbol' : 'EMA 50 Distance'}
                  </div>
                  <div className="grid-container">
                      {sortedStocks.map(renderStockCard)}
                  </div>
              </div>
          )}
        </>
      )}

      {/* Stock Report Modal */}
      {selectedSymbol && (
        <div className="modal-overlay" onClick={() => setSelectedSymbol(null)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <button className="close-btn" onClick={() => setSelectedSymbol(null)}>
              <X size={24} />
            </button>
            {reportContent ? (
              <div>
                <div style={{ borderBottom: '1px solid var(--border)', paddingBottom: '1rem', marginBottom: '1.5rem' }}>
                  <h2 style={{ color: 'white', fontSize: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Sparkles size={22} style={{ color: 'var(--neon-blue)' }} />
                    {selectedSymbol} Analysis & Research
                  </h2>
                </div>
                
                {/* Tabs Navigator */}
                <div style={{ display: 'flex', gap: '0.35rem', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem', marginBottom: '1.5rem', overflowX: 'auto' }}>
                  {reportTabs.map(tab => (
                    <button
                      key={tab.title}
                      onClick={() => setActiveTab(tab.title)}
                      className={`tab-nav-btn ${activeTab === tab.title ? 'active' : ''}`}
                    >
                      {tab.title}
                    </button>
                  ))}
                </div>

                <div className="report-markdown" style={{ minHeight: '350px' }}>
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {reportTabs.find(t => t.title === activeTab)?.content || reportContent}
                  </ReactMarkdown>
                </div>
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                Loading {selectedSymbol} analytical report...
              </div>
            )}
          </div>
        </div>
      )}

      {/* Investment Principles Modal */}
      {showPrinciples && (
        <div className="modal-overlay" onClick={() => setShowPrinciples(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '900px' }}>
            <button className="close-btn" onClick={() => setShowPrinciples(false)}>
              <X size={24} />
            </button>
            <div className="report-markdown">
              {principlesContent ? (
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {principlesContent}
                </ReactMarkdown>
              ) : (
                "Loading principles..."
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
