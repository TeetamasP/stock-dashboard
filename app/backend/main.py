from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
import yfinance as yf
import pandas as pd
import numpy as np
import json
import os
import math
from datetime import datetime
from typing import List, Dict

app = FastAPI(title="4 Pillars Investment API")

# Enable CORS for React frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # In production, restrict this to your frontend URL
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WATCHLIST_FILE = os.path.join(BASE_DIR, 'watchlist.json')
PORTFOLIO_FILE = os.path.join(BASE_DIR, 'portfolio.json')
REPORTS_DIR = os.path.join(BASE_DIR, 'reports')
GEMINI_FILE = os.path.join(BASE_DIR, 'GEMINI.md')
DIST_DIR = os.path.join(BASE_DIR, 'app', 'frontend', 'dist')

def clean_float(val):
    if pd.isna(val) or math.isinf(val):
        return 0
    return float(val)

def calculate_drawdown(current_price, peak_price):
    if peak_price == 0 or pd.isna(peak_price) or pd.isna(current_price):
        return 0
    return ((current_price - peak_price) / peak_price) * 100

def calculate_rsi(data, window=14):
    delta = data['Close'].diff()
    gain = (delta.where(delta > 0, 0)).rolling(window=window).mean()
    loss = (-delta.where(delta < 0, 0)).rolling(window=window).mean()
    rs = gain / loss
    return 100 - (100 / (1 + rs))

def calculate_ema(data, window):
    return data['Close'].ewm(span=window, adjust=False).mean()

@app.get("/api/timing")
async def get_timing():
    if not os.path.exists(WATCHLIST_FILE):
        raise HTTPException(status_code=404, detail="Watchlist not found")

    with open(WATCHLIST_FILE, 'r', encoding='utf-8') as f:
        watchlist = json.load(f)
    
    portfolio = {}
    if os.path.exists(PORTFOLIO_FILE):
        with open(PORTFOLIO_FILE, 'r', encoding='utf-8') as f:
            portfolio = json.load(f)

    # Cash Reserve Management
    cash_usd = 25000.0
    if "CASH_USD" in portfolio:
        cash_usd = clean_float(portfolio["CASH_USD"])
    else:
        # Write default CASH_USD to portfolio.json so it is editable by the user
        portfolio["CASH_USD"] = cash_usd
        try:
            with open(PORTFOLIO_FILE, 'w', encoding='utf-8') as f:
                json.dump(portfolio, f, indent=2)
        except Exception as e:
            print(f"Error writing CASH_USD to portfolio.json: {e}")

    groups = watchlist
    
    # 4 Pillars configurations with Min/Max Drop Zones and RSI thresholds
    group_config = {
        "Foundation": {"target": -7.5, "targetMin": -5.0, "targetMax": -10.0, "rsiThreshold": 40, "weight": 4.0, "groupWeight": 20.0},
        "Hyper-Growth": {"target": -17.5, "targetMin": -15.0, "targetMax": -20.0, "rsiThreshold": 35, "weight": 10.0, "groupWeight": 30.0},
        "Soon": {"target": -25.0, "targetMin": -20.0, "targetMax": -30.0, "rsiThreshold": 35, "weight": 15.0, "groupWeight": 15.0},
        "Future": {"target": -35.0, "targetMin": -30.0, "targetMax": -50.0, "rsiThreshold": 35, "weight": 6.25, "groupWeight": 25.0}
    }

    ticker_to_group = {}
    for g, tickers in groups.items():
        for t in tickers:
            ticker_to_group[t] = g

    results = []
    target_tickers = [t for sublist in groups.values() for t in sublist]

    # First pass to fetch prices and calculate total stock value
    stock_data = {}
    total_stock_value = 0

    for symbol in target_tickers:
        try:
            ticker = yf.Ticker(symbol)
            hist = ticker.history(period="3y")
            if hist.empty: continue
            
            current_price = hist['Close'].iloc[-1]
            holding = portfolio.get(symbol, {"shares": 0, "avgPrice": 0})
            shares = holding.get("shares", 0)
            market_value = shares * current_price
            total_stock_value += market_value
            
            stock_data[symbol] = {
                "hist": hist,
                "current_price": current_price,
                "shares": shares,
                "avgPrice": holding.get("avgPrice", 0),
                "marketValue": market_value
            }
        except Exception as e:
            print(f"Error fetching {symbol}: {e}")

    total_portfolio_value = total_stock_value + cash_usd
    cash_weight = (cash_usd / total_portfolio_value * 100) if total_portfolio_value > 0 else 0

    # Second pass to build results with allocation %
    for symbol, data in stock_data.items():
        try:
            group = ticker_to_group.get(symbol, "Other")
            hist = data["hist"]
            current_price = data["current_price"]
            
            rsi_series = calculate_rsi(hist)
            rsi = rsi_series.iloc[-1] if not rsi_series.empty else None

            # Resample daily history to weekly
            hist_weekly = hist.resample('W').last()

            ema50_series = calculate_ema(hist_weekly, 50)
            ema50 = ema50_series.iloc[-1] if not ema50_series.empty else None

            ema100_series = calculate_ema(hist_weekly, 100)
            ema100 = ema100_series.iloc[-1] if not ema100_series.empty else None
            
            hist_3m = hist.tail(63) 
            peak_3m = hist_3m['High'].max()
            dd_3m = calculate_drawdown(current_price, peak_3m)
            
            config = group_config.get(group, {"target": -15.0, "targetMin": -15.0, "targetMax": -20.0, "rsiThreshold": 35, "weight": 0, "groupWeight": 0})
            target_dd = config["target"]
            target_min = config["targetMin"]
            target_max = config["targetMax"]
            rsi_threshold = config["rsiThreshold"]
            
            # Drawdown Target prices (Min/Max Drop Zones)
            target_price = peak_3m * (1 + (target_min / 100))
            target_price_max = peak_3m * (1 + (target_max / 100))
            
            dist_to_target = ((current_price - target_price) / target_price) * 100
            
            signal = "Wait"
            if dd_3m <= target_min:
                signal = "🎯 BUY ZONE"
                if rsi is not None and rsi < rsi_threshold:
                    signal = "💎 STRONG BUY"
            elif dist_to_target < 5:
                signal = "Watch"
            elif rsi is not None and rsi > 70:
                signal = "Take Profit"

            # Portfolio Metrics
            shares = data["shares"]
            avg_price = data["avgPrice"]
            market_value = data["marketValue"]
            actual_weight = (market_value / total_portfolio_value * 100) if total_portfolio_value > 0 else 0
            unrealized_pl = (market_value - (shares * avg_price)) if shares > 0 else 0
            unrealized_pl_pct = ((current_price - avg_price) / avg_price * 100) if avg_price > 0 else 0

            results.append({
                "symbol": symbol,
                "group": group,
                "targetWeight": config["weight"],
                "groupTargetWeight": config["groupWeight"],
                "actualWeight": round(clean_float(actual_weight), 2),
                "shares": shares,
                "avgPrice": avg_price,
                "marketValue": round(clean_float(market_value), 2),
                "unrealizedPL": round(clean_float(unrealized_pl), 2),
                "unrealizedPLPct": round(clean_float(unrealized_pl_pct), 2),
                "price": round(clean_float(current_price), 2),
                "targetPrice": round(clean_float(target_price), 2),
                "targetPriceMax": round(clean_float(target_price_max), 2),
                "drawdown3m": round(clean_float(dd_3m), 2),
                "targetDd": target_dd,
                "targetMin": target_min,
                "targetMax": target_max,
                "rsi": round(clean_float(rsi), 1) if rsi is not None else None,
                "rsiThreshold": rsi_threshold,
                "ema50": round(clean_float(ema50), 2) if ema50 is not None else None,
                "ema100": round(clean_float(ema100), 2) if ema100 is not None else None,
                "signal": signal,
                "lastUpdate": datetime.now().isoformat()
            })
        except Exception as e:
            print(f"Error processing {symbol}: {e}")

    # Fetch USD/THB Exchange Rate
    exchange_rate = 35.0 # Default fallback
    try:
        forex = yf.Ticker("USDTHB=X")
        hist_forex = forex.history(period="1d")
        if not hist_forex.empty:
            exchange_rate = hist_forex['Close'].iloc[-1]
    except Exception as e:
        print(f"Error fetching exchange rate: {e}")

    return {
        "summary": {
            "totalStockValue": round(clean_float(total_stock_value), 2),
            "cashUSD": round(clean_float(cash_usd), 2),
            "totalMarketValue": round(clean_float(total_portfolio_value), 2),
            "cashWeight": round(clean_float(cash_weight), 2),
            "exchangeRate": round(clean_float(exchange_rate), 4),
            "lastUpdate": datetime.now().isoformat()
        },
        "stocks": results
    }

@app.get("/api/report/{symbol}")
async def get_report(symbol: str):
    report_path = os.path.join(REPORTS_DIR, f"{symbol}.md")
    if not os.path.exists(report_path):
        raise HTTPException(status_code=404, detail="Report not found")
    with open(report_path, "r", encoding="utf-8") as f:
        return {"content": f.read()}

@app.get("/api/principles")
async def get_principles():
    if not os.path.exists(GEMINI_FILE):
        raise HTTPException(status_code=404, detail="Principles not found")
    with open(GEMINI_FILE, "r", encoding="utf-8") as f:
        return {"content": f.read()}

# Serve React static frontend build if dist folder exists
if os.path.exists(DIST_DIR):
    assets_dir = os.path.join(DIST_DIR, "assets")
    if os.path.exists(assets_dir):
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{full_path:path}")
    async def serve_frontend(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API route not found")
        file_path = os.path.join(DIST_DIR, full_path)
        if os.path.exists(file_path) and os.path.isfile(file_path):
            return FileResponse(file_path)
        return FileResponse(os.path.join(DIST_DIR, "index.html"))

if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("PORT", 8000))
    uvicorn.run(app, host="0.0.0.0", port=port)
