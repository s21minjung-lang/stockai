// ================================
// 네이버 금융 뉴스 스크래핑
// 시가총액 상위 기업 필터링
// ================================
const express = require('express');
const router = express.Router();
const https = require('https');

const TOP_COMPANIES = [
  '삼성전자', 'SK하이닉스', 'LG에너지솔루션', '삼성바이오로직스',
  '현대차', '기아', 'POSCO', '포스코', 'NAVER', '네이버',
  '카카오', 'LG화학', '삼성SDI', 'KB금융', '신한지주',
  '하나금융', '현대모비스', '삼성물산', 'SK텔레콤', 'KT',
  'LG전자', 'SK이노베이션', '셀트리온', '삼성생명', '한화에어로스페이스',
  '크래프톤', '엔씨소프트', '고려아연', '두산에너빌리티', 'HMM'
];

function fetchHTML(hostname, path) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname,
      path,
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
        'Accept-Language': 'ko-KR,ko;q=0.9',
      }
    };
    const req = https.request(options, (res) => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')));
    });
    req.on('error', reject);
    req.setTimeout(10000, () => { req.destroy(); reject(new Error('타임아웃')); });
    req.end();
  });
}

function parseNaverNews(html) {
  const news = [];
  const seen = new Set();
  const pattern = /<a[^>]+href="([^"]*)"[^>]*title="([^"]{10,100})"/g;
  const pattern2 = /<a[^>]+title="([^"]{10,100})"[^>]+href="([^"]*)"/g;

  const extract = (p) => {
    let match;
    while ((match = p.exec(html)) !== null) {
      const title = match[1].length > 20 ? match[1] : match[2];
      const url = match[1].length > 20 ? match[2] : match[1];
      const clean = title.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
      if (clean.length >= 10 && !seen.has(clean) && (url.includes('news') || url.includes('article'))) {
        seen.add(clean);
        news.push({ title: clean, url: url.startsWith('http') ? url : `https://finance.naver.com${url}`, sentiment: analyzeSentiment(clean) });
      }
    }
  };

  extract(pattern);
  extract(pattern2);

  const pattern3 = /<a[^>]+href="(\/news\/[^"]+)"[^>]*>([^<]{10,80})<\/a>/g;
  let m3;
  while ((m3 = pattern3.exec(html)) !== null) {
    const clean = m3[2].replace(/&amp;/g, '&').trim();
    if (clean.length >= 10 && !seen.has(clean)) {
      seen.add(clean);
      news.push({ title: clean, url: `https://finance.naver.com${m3[1]}`, sentiment: analyzeSentiment(clean) });
    }
  }

  return news;
}

function filterTopCompanyNews(newsList) {
  return newsList.filter(n => TOP_COMPANIES.some(c => n.title.includes(c)));
}

function analyzeSentiment(title) {
  const positive = ['급등','상승','호재','성장','매수','기대','강세','흑자','수익','돌파','신고가','반등','호실적','증가','확대','수주','계약','납품'];
  const negative = ['급락','하락','악재','우려','매도','약세','적자','손실','위기','폭락','감소','부진','리스크','관세','제재','소송'];
  const pos = positive.filter(w => title.includes(w)).length;
  const neg = negative.filter(w => title.includes(w)).length;
  if (pos > neg) return 'positive';
  if (neg > pos) return 'negative';
  return 'neutral';
}

async function generateAIRecommendations(news) {
  const Anthropic = require('@anthropic-ai/sdk');
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  const newsSummary = news.slice(0, 15).map(n =>
    `[${n.sentiment === 'positive' ? '긍정' : n.sentiment === 'negative' ? '부정' : '중립'}] ${n.title}`
  ).join('\n');

  const prompt = `오늘의 한국 주식 뉴스를 분석해서 투자 추천을 제공해주세요.

=== 오늘의 주요 뉴스 ===
${newsSummary}

위 뉴스를 바탕으로 투자 추천을 아래 JSON 형식으로만 반환하세요 (마크다운 없이 순수 JSON):
{
  "recommendations": [
    {
      "ticker": "종목코드(예:005930)",
      "name": "종목명",
      "action": "buy 또는 sell 또는 hold",
      "currentPrice": 현재가숫자,
      "targetPrice": 목표가숫자,
      "confidence": 신뢰도숫자(0-100),
      "reason": "뉴스 근거 포함한 추천 이유 2-3문장",
      "risk": "low 또는 medium 또는 high"
    }
  ],
  "marketSummary": "오늘 뉴스 기반 시장 상황 요약 3-4문장",
  "generatedAt": "${new Date().toISOString()}"
}

뉴스에 언급된 기업 위주로 4-5개 추천하세요.`;

  const response = await client.messages.create({
    model: 'claude-sonnet-4-20250514',
    max_tokens: 1500,
    messages: [{ role: 'user', content: prompt }],
  });

  const text = response.content[0].text.replace(/```json|```/g, '').trim();
  return JSON.parse(text);
}

router.get('/', async (req, res) => {
  try {
    const html = await fetchHTML('finance.naver.com', '/news/mainnews.naver');
    let allNews = parseNaverNews(html);
    let filtered = filterTopCompanyNews(allNews);
    if (filtered.length < 3) filtered = allNews.slice(0, 10);
    const news = filtered.slice(0, 10).map(n => ({ ...n, date: '오늘' }));
    res.json({ news: news.length > 0 ? news : getFallbackNews(), source: news.length > 0 ? 'naver' : 'fallback' });
  } catch (err) {
    console.error('뉴스 오류:', err.message);
    res.json({ news: getFallbackNews(), source: 'fallback' });
  }
});

router.get('/recommendations', async (req, res) => {
  try {
    let news = [];
    try {
      const html = await fetchHTML('finance.naver.com', '/news/mainnews.naver');
      const all = parseNaverNews(html);
      news = filterTopCompanyNews(all).slice(0, 15);
      if (news.length < 3) news = all.slice(0, 15);
    } catch { news = getFallbackNews(); }
    const recommendations = await generateAIRecommendations(news);
    res.json(recommendations);
  } catch (err) {
    res.status(500).json({ error: 'AI 추천 오류: ' + err.message });
  }
});

function getFallbackNews() {
  return [
    { title: '삼성전자, HBM4 양산 본격화… 엔비디아 납품 기대감 고조', sentiment: 'positive', date: '오늘' },
    { title: 'SK하이닉스 외국인 순매수 5일 연속, 반도체 업종 강세', sentiment: 'positive', date: '오늘' },
    { title: '현대차, 미국 관세 우려로 주가 하락세', sentiment: 'negative', date: '오늘' },
    { title: '카카오, AI 사업 재편 가속화… 흑자 전환 목표', sentiment: 'positive', date: '오늘' },
    { title: '미 연준 금리 인하 신중론 재확인', sentiment: 'negative', date: '오늘' },
  ];
}

module.exports = router;