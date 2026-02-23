// ================================
// AI 라우터 - Claude AI 연동
// 채팅 상담 + 종목 추천
// ================================
const express = require('express');
const router = express.Router();
const Anthropic = require('@anthropic-ai/sdk');
const Trade = require('../models/Trade');

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// ── 사용자 포트폴리오 요약 생성 ──────────────
async function getPortfolioContext() {
  const trades = await Trade.find().sort({ date: -1 }).limit(50);
  if (trades.length === 0) return '아직 거래 내역이 없습니다.';

  const buyTrades  = trades.filter(t => t.type === 'buy');
  const sellTrades = trades.filter(t => t.type === 'sell');
  const totalInvested = buyTrades.reduce((s, t) => s + t.total, 0);

  // 보유 종목
  const holdingsMap = {};
  trades.forEach(t => {
    if (!holdingsMap[t.ticker]) holdingsMap[t.ticker] = { name: t.name, qty: 0, invested: 0 };
    if (t.type === 'buy') { holdingsMap[t.ticker].qty += t.qty; holdingsMap[t.ticker].invested += t.total; }
    else { holdingsMap[t.ticker].qty -= t.qty; }
  });
  const holdings = Object.entries(holdingsMap).filter(([, v]) => v.qty > 0);

  return `
사용자 포트폴리오 요약:
- 총 거래: ${trades.length}건 (매수 ${buyTrades.length}건 / 매도 ${sellTrades.length}건)
- 총 투자금: ${totalInvested.toLocaleString()}원
- 보유 종목: ${holdings.map(([k, v]) => `${v.name}(${k}) ${v.qty}주`).join(', ') || '없음'}
- 최근 거래 5건: ${trades.slice(0, 5).map(t => `${t.date.toISOString().split('T')[0]} ${t.name} ${t.type === 'buy' ? '매수' : '매도'} ${t.qty}주 @${t.price.toLocaleString()}원`).join(' | ')}
  `.trim();
}

// ── POST /api/ai/chat ──────────────────────────
// AI 주식 상담 채팅
router.post('/chat', async (req, res) => {
  try {
    const { messages } = req.body;
    if (!messages || !Array.isArray(messages)) {
      return res.status(400).json({ error: 'messages 배열이 필요합니다.' });
    }

    const portfolioContext = await getPortfolioContext();

    const systemPrompt = `당신은 한국 주식 시장 전문 AI 투자 상담사입니다.

${portfolioContext}

역할:
- 사용자의 거래 내역을 분석하고 개인화된 투자 조언 제공
- 최신 시장 트렌드와 종목 전망 분석
- 리스크 관리와 포트폴리오 다각화 조언
- 항상 한국어로 답변

주의사항:
- 모든 답변 마지막에 "⚠️ 본 내용은 AI 분석 참고용이며, 투자 최종 결정은 본인 책임입니다."를 반드시 추가
- 확실하지 않은 정보는 명확히 "불확실" 표시
- 과도한 레버리지나 투기적 투자는 권장하지 않음`;

    const response = await client.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 1000,
      system: systemPrompt,
      messages: messages.slice(-10), // 최근 10개 메시지만 전달
    });

    res.json({ reply: response.content[0].text });
  } catch (err) {
    res.status(500).json({ error: 'AI 응답 오류: ' + err.message });
  }
});

// ── GET /api/ai/recommendations ────────────────
// AI 종목 추천 (포트폴리오 기반)
router.get('/recommendations', async (req, res) => {
  try {
    const portfolioContext = await getPortfolioContext();

    const prompt = `${portfolioContext}

위 포트폴리오를 분석하고, 현재 한국 주식 시장 상황을 고려하여 투자 추천을 JSON 형식으로 제공해주세요.

반드시 아래 JSON 형식만 반환하세요 (마크다운 없이 순수 JSON):
{
  "recommendations": [
    {
      "ticker": "종목코드",
      "name": "종목명",
      "action": "buy 또는 sell 또는 hold",
      "currentPrice": "현재가(숫자)",
      "targetPrice": "목표가(숫자)",
      "confidence": 신뢰도(0-100),
      "reason": "추천 이유 (2-3문장)",
      "risk": "low 또는 medium 또는 high"
    }
  ],
  "marketSummary": "현재 시장 상황 요약 (3-4문장)",
  "generatedAt": "현재 시각 ISO 형식"
}

추천 종목은 4-5개, 한국 대형주 위주로 선정하세요.`;

    const response = await client.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 1500,
      messages: [{ role: 'user', content: prompt }],
    });

    const text = response.content[0].text.replace(/```json|```/g, '').trim();
    const data = JSON.parse(text);

    res.json(data);
  } catch (err) {
    res.status(500).json({ error: 'AI 추천 오류: ' + err.message });
  }
});

module.exports = router;
