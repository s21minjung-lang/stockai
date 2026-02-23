// ================================
// 포트폴리오 통계 라우터
// ================================
const express = require('express');
const router = express.Router();
const Trade = require('../models/Trade');

// ── GET /api/portfolio/stats ───────────────────
// 전체 통계 요약
router.get('/stats', async (req, res) => {
  try {
    const trades = await Trade.find().sort({ date: 1 });

    const buyTrades  = trades.filter(t => t.type === 'buy');
    const sellTrades = trades.filter(t => t.type === 'sell');

    const totalInvested = buyTrades.reduce((s, t) => s + t.total, 0);
    const totalSold     = sellTrades.reduce((s, t) => s + t.total, 0);

    // 보유 종목 계산
    const holdingsMap = {};
    trades.forEach(t => {
      if (!holdingsMap[t.ticker]) holdingsMap[t.ticker] = { name: t.name, qty: 0, invested: 0 };
      if (t.type === 'buy') {
        holdingsMap[t.ticker].qty      += t.qty;
        holdingsMap[t.ticker].invested += t.total;
      } else {
        holdingsMap[t.ticker].qty      -= t.qty;
        holdingsMap[t.ticker].invested -= (holdingsMap[t.ticker].invested / (holdingsMap[t.ticker].qty + t.qty)) * t.qty;
      }
    });

    const holdings = Object.entries(holdingsMap)
      .filter(([, v]) => v.qty > 0)
      .map(([ticker, v]) => ({
        ticker,
        name: v.name,
        qty: v.qty,
        avgPrice: Math.round(v.invested / v.qty),
        invested: Math.round(v.invested),
      }));

    // 실현 손익 (매도금액 - 해당 주식 매수원가)
    const realizedPnl = totalSold - buyTrades
      .filter(t => sellTrades.some(s => s.ticker === t.ticker))
      .reduce((s, t) => s + t.total, 0);

    res.json({
      summary: {
        totalTrades:   trades.length,
        buyCount:      buyTrades.length,
        sellCount:     sellTrades.length,
        totalInvested: Math.round(totalInvested),
        totalSold:     Math.round(totalSold),
        realizedPnl:   Math.round(realizedPnl),
        winRate:       trades.length > 0
          ? Math.round((sellTrades.length / trades.length) * 100)
          : 0,
      },
      holdings,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/portfolio/by-ticker ──────────────
// 종목별 거래 요약
router.get('/by-ticker', async (req, res) => {
  try {
    const result = await Trade.aggregate([
      {
        $group: {
          _id: '$ticker',
          name:       { $last: '$name' },
          totalBuy:   { $sum: { $cond: [{ $eq: ['$type', 'buy']  }, '$total', 0] } },
          totalSell:  { $sum: { $cond: [{ $eq: ['$type', 'sell'] }, '$total', 0] } },
          buyCount:   { $sum: { $cond: [{ $eq: ['$type', 'buy']  }, 1, 0] } },
          sellCount:  { $sum: { $cond: [{ $eq: ['$type', 'sell'] }, 1, 0] } },
          lastDate:   { $max: '$date' },
        }
      },
      { $sort: { totalBuy: -1 } }
    ]);

    res.json(result.map(r => ({
      ticker:    r._id,
      name:      r.name,
      totalBuy:  Math.round(r.totalBuy),
      totalSell: Math.round(r.totalSell),
      pnl:       Math.round(r.totalSell - r.totalBuy),
      buyCount:  r.buyCount,
      sellCount: r.sellCount,
      lastDate:  r.lastDate,
    })));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
