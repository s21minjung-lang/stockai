// ================================
// StockAI Backend - 메인 서버
// ================================
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');

const tradeRoutes = require('./routes/trades');
const aiRoutes = require('./routes/ai');
const portfolioRoutes = require('./routes/portfolio');
const newsRoutes = require('./routes/news');


const app = express();
const PORT = process.env.PORT || 3001;

// ── 보안 미들웨어 ──────────────────────────────
app.use(helmet());
app.use(cors({
  origin: process.env.FRONTEND_URL || '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

// Rate limiting (1분에 100요청)
app.use(rateLimit({
  windowMs: 60 * 1000,
  max: 100,
  message: { error: '요청이 너무 많습니다. 잠시 후 다시 시도해주세요.' },
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// ── MongoDB 연결 ───────────────────────────────
mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log('✅ MongoDB 연결 성공'))
  .catch((err) => {
    console.error('❌ MongoDB 연결 실패:', err.message);
    process.exit(1);
  });

// ── 라우터 등록 ────────────────────────────────
app.use('/api/trades', tradeRoutes);        // 거래 기록 CRUD
app.use('/api/ai', aiRoutes);              // AI 추천 & 채팅
app.use('/api/portfolio', portfolioRoutes); // 포트폴리오 통계
// ── 헬스체크 ──────────────────────────────────
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
  });
});

// ── 404 & 에러 핸들러 ─────────────────────────
app.use((req, res) => {
  res.status(404).json({ error: '존재하지 않는 엔드포인트입니다.' });
});

app.use((err, req, res, next) => {
  console.error('서버 오류:', err);
  res.status(500).json({ error: '서버 오류가 발생했습니다.', detail: err.message });
});

app.listen(PORT, () => {
  console.log(`🚀 StockAI 서버 실행 중: http://localhost:${PORT}`);
});
