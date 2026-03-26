const express = require('express');
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const cors = require('cors');

const app = express();
const PORT = 3000;
const DB_PATH = path.join(__dirname, 'db.json');

// 中间件
app.use(cors());
app.use(express.json());
app.use(express.static('public')); // 托管前端静态文件

// 初始化数据库
const initDB = () => {
  if (!fs.existsSync(DB_PATH)) {
    fs.writeFileSync(DB_PATH, JSON.stringify({ tokens: [] }, null, 2), 'utf8');
  }
};
initDB();

// 读取/写入数据库
const readDB = () => JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
const writeDB = (data) => fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2), 'utf8');

// 1. 生成购买后的唯一答题token（模拟购买接口）
app.post('/api/generate-token', (req, res) => {
  const db = readDB();
  const token = uuidv4(); // 生成唯一凭证
  db.tokens.push({
    token,
    status: 'unused', // unused=未答题, answered=已答题
    report: null,     // 存储测评报告数据
    createTime: new Date().toLocaleString()
  });
  writeDB(db);
  res.json({
    code: 200,
    msg: '购买成功，生成答题凭证',
    data: {
      token,
      accessUrl: `http://localhost:${PORT}/index.html?token=${token}` // 答题链接
    }
  });
});

// 2. 验证token状态（答题前校验）
app.get('/api/verify-token', (req, res) => {
  const { token } = req.query;
  if (!token) {
    return res.json({ code: 400, msg: '缺少答题凭证', data: { valid: false } });
  }

  const db = readDB();
  const tokenRecord = db.tokens.find(item => item.token === token);
  
  if (!tokenRecord) {
    return res.json({ code: 403, msg: '无效的答题凭证，请重新购买', data: { valid: false } });
  }

  // 返回token状态：未答题→允许答题，已答题→跳报告
  res.json({
    code: 200,
    msg: 'token验证成功',
    data: {
      valid: true,
      status: tokenRecord.status, // 'unused'/'answered'
      report: tokenRecord.report
    }
  });
});

// 3. 提交测评结果（生成报告+标记为已答题）
app.post('/api/submit-quiz', (req, res) => {
  const { token, answers, score, report } = req.body;
  if (!token || !answers || !report) {
    return res.json({ code: 400, msg: '参数不全', data: null });
  }

  const db = readDB();
  const tokenIndex = db.tokens.findIndex(item => item.token === token);
  
  if (tokenIndex === -1) {
    return res.json({ code: 403, msg: '无效的token', data: null });
  }

  const tokenRecord = db.tokens[tokenIndex];
  if (tokenRecord.status === 'answered') {
    return res.json({ code: 403, msg: '已完成测评，不可重复提交', data: null });
  }

  // 更新状态+存储报告
  db.tokens[tokenIndex] = {
    ...tokenRecord,
    status: 'answered',
    report: report, // 存储完整测评报告
    submitTime: new Date().toLocaleString(),
    score: score // 存储测评得分
  };
  writeDB(db);

  res.json({
    code: 200,
    msg: '测评提交成功，即将展示报告',
    data: {
      reportUrl: `http://localhost:${PORT}/report.html?token=${token}`
    }
  });
});

// 4. 获取测评报告（供报告页调用）
app.get('/api/get-report', (req, res) => {
  const { token } = req.query;
  if (!token) {
    return res.json({ code: 400, msg: '缺少token', data: null });
  }

  const db = readDB();
  const tokenRecord = db.tokens.find(item => item.token === token);
  
  if (!tokenRecord || !tokenRecord.report) {
    return res.json({ code: 403, msg: '暂无测评报告', data: null });
  }

  res.json({
    code: 200,
    msg: '报告获取成功',
    data: tokenRecord.report
  });
});

// 启动服务
app.listen(PORT, () => {
  console.log(`========================================`);
  console.log(`  服务已启动成功！`);
  console.log(`  本地访问地址：http://localhost:${PORT}`);
  console.log(`========================================`);
  // 自动打开浏览器
  const { exec } = require('child_process');
  exec(`start http://localhost:${PORT}`);
});