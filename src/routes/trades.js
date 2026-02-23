// ================================
// 거래 기록 라우터
// GET/POST/PUT/DELETE + CSV 업로드
// ================================
const express = require('express');
const router = express.Router();
const multer = require('multer');
const { parse } = require('csv-parse/sync');
const Trade = require('../models/Trade');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

// ── GET /api/trades ────────────────────────────
// 거래 목록 조회 (필터, 정렬, 페이지네이션)
router.get('/', async (req, res) => {
  try {
    const { ticker, type, from, to, page = 1, limit = 50 } = req.query;

    const filter = {};
    if (ticker) filter.ticker = ticker.toUpperCase();
    if (type)   filter.type = type;
    if (from || to) {
      filter.date = {};
      if (from) filter.date.$gte = new Date(from);
      if (to)   filter.date.$lte = new Date(to);
    }

    const total = await Trade.countDocuments(filter);
    const trades = await Trade.find(filter)
      .sort({ date: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));

    res.json({
      trades,
      pagination: { total, page: Number(page), limit: Number(limit), pages: Math.ceil(total / limit) }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/trades ───────────────────────────
// 단일 거래 추가
router.post('/', async (req, res) => {
  try {
    const { ticker, name, type, qty, price, date, memo, fee } = req.body;
    const trade = new Trade({ ticker, name, type, qty, price, date, memo, fee });
    await trade.save();
    res.status(201).json({ message: '거래가 추가되었습니다.', trade });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ── POST /api/trades/upload ────────────────────
// CSV 파일 업로드 (일괄 등록)
router.post('/upload', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: '파일이 없습니다.' });

    const content = req.file.buffer.toString('utf-8');
    const records = parse(content, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    });

    // CSV 컬럼 매핑: ticker, name, type, qty, price, date
    const trades = records.map(r => ({
      ticker: (r.ticker || r['종목코드'] || '').toUpperCase(),
      name:   r.name   || r['종목명'] || r.ticker,
      type:   (r.type  || r['유형'] || 'buy').toLowerCase(),
      qty:    Number(r.qty   || r['수량']),
      price:  Number(r.price || r['단가']),
      date:   new Date(r.date || r['날짜']),
      memo:   r.memo   || r['메모'] || '',
      fee:    Number(r.fee || r['수수료'] || 0),
    })).filter(t => t.ticker && t.qty > 0 && t.price > 0);

    if (trades.length === 0) {
      return res.status(400).json({ error: '유효한 거래 데이터가 없습니다. CSV 형식을 확인해주세요.' });
    }

    // 일괄 저장 (total 자동 계산을 위해 insertMany 대신 save 사용)
    const saved = await Promise.all(trades.map(t => new Trade(t).save()));

    res.status(201).json({
      message: `${saved.length}건의 거래가 업로드되었습니다.`,
      count: saved.length,
    });
  } catch (err) {
    res.status(400).json({ error: '파일 파싱 오류: ' + err.message });
  }
});

// ── PUT /api/trades/:id ────────────────────────
// 거래 수정
router.put('/:id', async (req, res) => {
  try {
    const trade = await Trade.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!trade) return res.status(404).json({ error: '거래를 찾을 수 없습니다.' });
    res.json({ message: '거래가 수정되었습니다.', trade });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ── DELETE /api/trades/:id ─────────────────────
// 거래 삭제
router.delete('/:id', async (req, res) => {
  try {
    const trade = await Trade.findByIdAndDelete(req.params.id);
    if (!trade) return res.status(404).json({ error: '거래를 찾을 수 없습니다.' });
    res.json({ message: '거래가 삭제되었습니다.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
