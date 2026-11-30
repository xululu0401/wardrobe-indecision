/**
 * UI 控制器
 */

export const UI = {
  currentResult: null,
  
  /**
   * 初始化
   */
  init() {
    this.loadDefaults();
    this.renderTempInputs();
    this.loadFromStorage();
  },
  
  /**
   * 加载默认数据
   */
  loadDefaults() {
    const defaults = {
      historical: [
        { max: 12, min: 3 },
        { max: 15, min: 5 },
        { max: 18, min: 8 },
        { max: 20, min: 9 },
        { max: 19, min: 10 },
        { max: 21, min: 11 },
        { max: 22, min: 12 }
      ],
      future: [
        { max: 23, min: 13 },
        { max: 24, min: 14 },
        { max: 22, min: 13 },
        { max: 20, min: 11 },
        { max: 18, min: 9 },
        { max: 19, min: 10 },
        { max: 21, min: 12 }
      ]
    };
    
    this.defaults = defaults;
  },
  
  /**
   * 渲染温度输入框
   */
  renderTempInputs() {
    const historicalContainer = document.getElementById('historical-temps');
    const futureContainer = document.getElementById('future-temps');
    
    historicalContainer.innerHTML = this.defaults.historical.map((temp, i) => `
      <div class="temp-input-row">
        <span>第${i + 1}天</span>
        <input type="number" id="hist-max-${i}" value="${temp.max}" placeholder="最高温" />
        <input type="number" id="hist-min-${i}" value="${temp.min}" placeholder="最低温" />
      </div>
    `).join('');
    
    futureContainer.innerHTML = this.defaults.future.map((temp, i) => `
      <div class="temp-input-row">
        <span>第${i + 1}天</span>
        <input type="number" id="fut-max-${i}" value="${temp.max}" placeholder="最高温" />
        <input type="number" id="fut-min-${i}" value="${temp.min}" placeholder="最低温" />
      </div>
    `).join('');
  },
  
  /**
   * 收集输入数据
   */
  collectInput() {
    const historical = [];
    const future = [];
    
    for (let i = 0; i < 7; i++) {
      historical.push({
        max: parseFloat(document.getElementById(`hist-max-${i}`).value),
        min: parseFloat(document.getElementById(`hist-min-${i}`).value)
      });
      
      future.push({
        max: parseFloat(document.getElementById(`fut-max-${i}`).value),
        min: parseFloat(document.getElementById(`fut-min-${i}`).value)
      });
    }
    
    return {
      historical,
      future,
      threshold: parseFloat(document.getElementById('threshold').value),
      season: document.getElementById('season').value,
      wardrobe: {
        heavyWinter: 8,
        lightWinter: 12,
        transition: 15,
        lightSummer: 10,
        heavySummer: 5
      },
      discomfortCostPerDay: 5
    };
  },
  
  /**
   * 执行分析
   */
  analyze() {
    try {
      const input = this.collectInput();
      const result = window.AppCore.analyze(input);
      
      this.currentResult = { input, result };
      this.displayResult(result, input);
      this.saveToStorage();
      
      // 滚动到结果区域
      document.getElementById('result').style.display = 'block';
      document.getElementById('result').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (error) {
      alert('分析出错：' + error.message);
      console.error(error);
    }
  },
  
  /**
   * 显示结果
   */
  displayResult(result, input) {
    // 裁决
    this.displayVerdict(result.verdict);
    
    // 评分
    this.displayScores(result.stability, result.risk);
    
    // 温度时间线图
    this.drawTimeline(result.temperatures, input.threshold, input.season);
    
    // 切换顺序
    this.displaySequence(result.switchingSequence);
    
    // 方案对比
    this.displayComparison(result.scenarios);
  },
  
  /**
   * 显示裁决
   */
  displayVerdict(verdict) {
    const banner = document.getElementById('verdict-banner');
    const label = document.getElementById('verdict-label');
    const desc = document.getElementById('verdict-desc');
    
    const verdictConfig = {
      'switch_now': {
        label: '✅ 现在切换',
        desc: '温度稳定，风险可控，可以开始换季了',
        color: 'linear-gradient(135deg, #11998e 0%, #38ef7d 100%)'
      },
      'wait': {
        label: '⏳ 再等 2-3 天',
        desc: '温度趋势向好，但还需要观察几天',
        color: 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)'
      },
      'transition': {
        label: '🔄 过渡混穿',
        desc: '温度不够稳定，建议分批逐步切换',
        color: 'linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)'
      },
      'keep': {
        label: '⛔ 保持现状',
        desc: '现在还不是换季的时候',
        color: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)'
      }
    };
    
    const config = verdictConfig[verdict.code];
    label.textContent = config.label;
    desc.textContent = config.desc;
    banner.style.background = config.color;
  },
  
  /**
   * 显示评分
   */
  displayScores(stability, risk) {
    document.getElementById('stability-score').textContent = stability.total;
    document.getElementById('stability-detail').innerHTML = `
      <div style="font-size: 12px; color: #666; margin-top: 8px;">
        连续达标 ${stability.consecutiveDays} 天 · 温差 std ${stability.rangeStd}°C<br>
        趋势斜率 ${stability.slope}°C/天
      </div>
    `;
    
    document.getElementById('risk-score').textContent = risk.total;
    document.getElementById('risk-detail').innerHTML = `
      <div style="font-size: 12px; color: #666; margin-top: 8px;">
        最大温差 ${risk.maxChange}°C<br>
        反向天数 ${risk.reverseDayCount} 天
      </div>
    `;
  },
  
  /**
   * 绘制温度时间线
   */
  drawTimeline(temperatures, threshold, season) {
    const canvas = document.getElementById('timeline-chart');
    const ctx = canvas.getContext('2d');
    
    // 设置画布尺寸
    canvas.width = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;
    
    const { historical, future } = temperatures;
    const allTemps = [...historical, ...future];
    const width = canvas.width;
    const height = canvas.height;
    const padding = 40;
    
    // 计算范围
    const minTemp = Math.min(...allTemps.filter(t => t !== null));
    const maxTemp = Math.max(...allTemps.filter(t => t !== null));
    const tempRange = maxTemp - minTemp;
    
    // 清空画布
    ctx.clearRect(0, 0, width, height);
    
    // 绘制背景网格
    ctx.strokeStyle = '#e0e0e0';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 5; i++) {
      const y = padding + (height - 2 * padding) * i / 5;
      ctx.beginPath();
      ctx.moveTo(padding, y);
      ctx.lineTo(width - padding, y);
      ctx.stroke();
    }
    
    // 绘制阈值线
    const thresholdY = height - padding - ((threshold - minTemp) / tempRange) * (height - 2 * padding);
    ctx.strokeStyle = '#ff6b6b';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(padding, thresholdY);
    ctx.lineTo(width - padding, thresholdY);
    ctx.stroke();
    ctx.setLineDash([]);
    
    // 阈值标签
    ctx.fillStyle = '#ff6b6b';
    ctx.font = '12px sans-serif';
    ctx.fillText(`${threshold}°C`, width - padding + 5, thresholdY + 4);
    
    // 绘制温度曲线
    const pointSpacing = (width - 2 * padding) / (allTemps.length - 1);
    
    // 历史温度（蓝色实线）
    ctx.strokeStyle = '#667eea';
    ctx.lineWidth = 3;
    ctx.beginPath();
    historical.forEach((temp, i) => {
      const x = padding + i * pointSpacing;
      const y = height - padding - ((temp - minTemp) / tempRange) * (height - 2 * padding);
      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    });
    ctx.stroke();
    
    // 未来温度（紫色虚线）
    ctx.strokeStyle = '#764ba2';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 5]);
    ctx.beginPath();
    future.forEach((temp, i) => {
      const x = padding + (historical.length + i) * pointSpacing;
      const y = height - padding - ((temp - minTemp) / tempRange) * (height - 2 * padding);
      if (i === 0) {
        const lastHistX = padding + (historical.length - 1) * pointSpacing;
        const lastHistY = height - padding - ((historical[historical.length - 1] - minTemp) / tempRange) * (height - 2 * padding);
        ctx.moveTo(lastHistX, lastHistY);
      }
      ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    
    // 绘制数据点
    allTemps.forEach((temp, i) => {
      const x = padding + i * pointSpacing;
      const y = height - padding - ((temp - minTemp) / tempRange) * (height - 2 * padding);
      
      ctx.fillStyle = i < historical.length ? '#667eea' : '#764ba2';
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, 2 * Math.PI);
      ctx.fill();
    });
    
    // Y轴标签
    ctx.fillStyle = '#666';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'right';
    for (let i = 0; i <= 5; i++) {
      const temp = minTemp + (maxTemp - minTemp) * (5 - i) / 5;
      const y = padding + (height - 2 * padding) * i / 5;
      ctx.fillText(temp.toFixed(0) + '°C', padding - 10, y + 4);
    }
    
    // X轴标签（历史/未来分界）
    ctx.textAlign = 'center';
    const dividerX = padding + historical.length * pointSpacing;
    ctx.fillText('↓ 未来预测', dividerX, height - 10);
  },
  
  /**
   * 显示切换顺序
   */
  displaySequence(sequence) {
    const list = document.getElementById('sequence-list');
    list.innerHTML = sequence.map(item => `
      <li class="sequence-item">
        <div>
          <span class="sequence-priority">${item.priority}</span>
          <strong>${item.name}</strong>: ${item.from} → ${item.to}
          (${item.count} 件)
        </div>
        <div style="color: #666; font-size: 14px;">
          约 ${item.estimatedMinutes} 分钟
        </div>
      </li>
    `).join('');
  },
  
  /**
   * 显示方案对比
   */
  displayComparison(scenarios) {
    const table = document.getElementById('comparison-table');
    table.innerHTML = `
      <thead>
        <tr>
          <th>时机</th>
          <th>风险 (%)</th>
          <th>避免不适天数</th>
          <th>说明</th>
        </tr>
      </thead>
      <tbody>
        ${scenarios.map(s => `
          <tr>
            <td><strong>${s.timing}</strong></td>
            <td>${s.risk}%</td>
            <td>${s.avoidedDays} 天</td>
            <td>${s.description}</td>
          </tr>
        `).join('')}
      </tbody>
    `;
  },
  
  /**
   * 导出 CSV
   */
  exportCSV() {
    if (!this.currentResult) return;
    
    const { input, result } = this.currentResult;
    let csv = 'Category,Value\n';
    csv += `Season,${input.season}\n`;
    csv += `Threshold,${input.threshold}\n`;
    csv += `Verdict,${result.verdict.label}\n`;
    csv += `Stability,${result.stability.total}\n`;
    csv += `Risk,${result.risk.total}\n`;
    csv += `\nSwitching Sequence,Priority,From,To,Count,Minutes\n`;
    
    result.switchingSequence.forEach(item => {
      csv += `${item.name},${item.priority},${item.from},${item.to},${item.count},${item.estimatedMinutes}\n`;
    });
    
    this.downloadFile(csv, 'wardrobe-analysis.csv', 'text/csv');
  },
  
  /**
   * 导出 Markdown
   */
  exportMarkdown() {
    if (!this.currentResult) return;
    
    const { input, result } = this.currentResult;
    let md = '# 衣服还没想好 · 换季诊断报告\n\n';
    md += `## 诊断结果\n\n`;
    md += `**${result.verdict.label}**\n\n`;
    md += `- 稳定性评分：${result.stability.total}/100\n`;
    md += `- 风险评分：${result.risk.total}/100\n`;
    md += `- 连续达标天数：${result.stability.consecutiveDays} 天\n`;
    md += `- 反向天数：${result.risk.reverseDayCount} 天\n\n`;
    
    md += `## 切换顺序\n\n`;
    result.switchingSequence.forEach(item => {
      md += `${item.priority}. **${item.name}**: ${item.from} → ${item.to} (${item.count} 件，约 ${item.estimatedMinutes} 分钟)\n`;
    });
    
    md += `\n## 方案对比\n\n`;
    md += `| 时机 | 风险 | 避免不适天数 | 说明 |\n`;
    md += `|------|------|--------------|------|\n`;
    result.scenarios.forEach(s => {
      md += `| ${s.timing} | ${s.risk}% | ${s.avoidedDays} 天 | ${s.description} |\n`;
    });
    
    this.downloadFile(md, 'wardrobe-analysis.md', 'text/markdown');
  },
  
  /**
   * 导出 JSON
   */
  exportJSON() {
    if (!this.currentResult) return;
    
    const json = JSON.stringify(this.currentResult, null, 2);
    this.downloadFile(json, 'wardrobe-analysis.json', 'application/json');
  },
  
  /**
   * 导出结果卡 PNG
   */
  exportPNG() {
    if (!this.currentResult) return;
    
    const { result } = this.currentResult;
    
    // 创建临时 canvas
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext('2d');
    
    // 背景渐变
    const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
    gradient.addColorStop(0, '#667eea');
    gradient.addColorStop(1, '#764ba2');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // 白色内容区
    ctx.fillStyle = 'white';
    ctx.fillRect(40, 40, canvas.width - 80, canvas.height - 80);
    
    // 标题
    ctx.fillStyle = '#333';
    ctx.font = 'bold 60px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('衣服还没想好', canvas.width / 2, 150);
    
    // 副标题
    ctx.font = '30px sans-serif';
    ctx.fillStyle = '#666';
    ctx.fillText('换季时机诊断', canvas.width / 2, 210);
    
    // 裁决
    ctx.fillStyle = '#667eea';
    ctx.font = 'bold 80px sans-serif';
    ctx.fillText(result.verdict.label, canvas.width / 2, 350);
    
    // 评分
    ctx.font = 'bold 40px sans-serif';
    ctx.fillStyle = '#333';
    ctx.fillText(`稳定性 ${result.stability.total}`, canvas.width / 2, 480);
    ctx.fillText(`风险 ${result.risk.total}`, canvas.width / 2, 550);
    
    // 详细信息
    ctx.font = '28px sans-serif';
    ctx.fillStyle = '#666';
    ctx.textAlign = 'left';
    let y = 650;
    ctx.fillText(`连续达标：${result.stability.consecutiveDays} 天`, 100, y);
    y += 50;
    ctx.fillText(`反向天数：${result.risk.reverseDayCount} 天`, 100, y);
    y += 50;
    ctx.fillText(`温差 std：${result.stability.rangeStd}°C`, 100, y);
    
    // 底部说明
    ctx.font = '24px sans-serif';
    ctx.fillStyle = '#999';
    ctx.textAlign = 'center';
    ctx.fillText('数据仅供参考 · 实际请结合个人情况', canvas.width / 2, canvas.height - 100);
    
    // 下载
    canvas.toBlob(blob => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'wardrobe-result.png';
      a.click();
      URL.revokeObjectURL(url);
    });
  },
  
  /**
   * 下载文件
   */
  downloadFile(content, filename, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  },
  
  /**
   * 保存到 LocalStorage
   */
  saveToStorage() {
    if (this.currentResult) {
      localStorage.setItem('wardrobe-analysis', JSON.stringify(this.currentResult));
    }
  },
  
  /**
   * 从 LocalStorage 加载
   */
  loadFromStorage() {
    const saved = localStorage.getItem('wardrobe-analysis');
    if (saved) {
      try {
        this.currentResult = JSON.parse(saved);
        // 可以选择性地恢复输入字段
      } catch (e) {
        console.error('Failed to load from storage:', e);
      }
    }
  }
};
