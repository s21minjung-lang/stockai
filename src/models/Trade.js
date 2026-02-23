// ================================
// 거래 기록 모델 (MongoDB Schema)
// ================================
const mongoose = require('mongoose');

const tradeSchema = new mongoose.Schema({
  // 종목 정보
  ticker:  { type: String, required: true, uppercase: true, trim: true }, // 예: 005930
  name:    { type: String, required: true, trim: true },                  // 예: 삼성전자

  // 거래 정보
  type:    { type: String, enum: ['buy', 'sell'], required: true },
  qty:     { type: Number, required: true, min: 1 },
  price:   { type: Number, required: true, min: 0 },
  total:   { type: Number },   // qty * price (자동 계산)
  date:    { type: Date, required: true },

  // 메모
  memo:    { type: String, default: '' },

  // 수수료 (선택)
  fee:     { type: Number, default: 0 },

}, { timestamps: true }); // createdAt, updatedAt 자동 추가

// total 자동 계산
tradeSchema.pre('save', function (next) {
  this.total = this.qty * this.price;
  next();
});

// 인덱스 (검색 최적화)
tradeSchema.index({ ticker: 1, date: -1 });
tradeSchema.index({ type: 1 });

module.exports = mongoose.model('Trade', tradeSchema);
