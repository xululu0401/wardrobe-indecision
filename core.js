/**
 * 衣服还没想好 · 换季时机诊断引擎
 * 
 * 核心算法：
 * 1. 稳定性评分（0-100）：连续达标天数 + 温差波动 + 趋势一致性
 * 2. 风险评分（0-100）：预测温差 + 反向天数
 * 3. 裁决逻辑：基于稳定性和风险的四象限判断
 * 4. 切换顺序：春秋不同的优先级序列
 */

export const AppCore = {
  /**
   * 计算日均温
   */
  calculateDailyAvg(tempMax, tempMin) {
    if (typeof tempMax !== 'number' || typeof tempMin !== 'number') {
      return null;
    }
    return (tempMax + tempMin) / 2;
  },

  /**
   * 计算昼夜温差
   */
  calculateDailyRange(tempMax, tempMin) {
    if (typeof tempMax !== 'number' || typeof tempMin !== 'number') {
      return null;
    }
    return tempMax - tempMin;
  },

  /**
   * 计算移动平均
   */
  calculateMovingAverage(temps, windowSize = 7) {
    if (!Array.isArray(temps) || temps.length === 0) return null;
    const validTemps = temps.filter(t => t !== null && typeof t === 'number');
    if (validTemps.length === 0) return null;
    
    const window = validTemps.slice(-Math.min(windowSize, validTemps.length));
    return window.reduce((sum, t) => sum + t, 0) / window.length;
  },

  /**
   * 计算线性趋势斜率（最小二乘法）
   */
  calculateTrendSlope(temps) {
    if (!Array.isArray(temps) || temps.length < 2) return 0;
    
    const validTemps = temps.filter(t => t !== null && typeof t === 'number');
    if (validTemps.length < 2) return 0;
    
    const n = validTemps.length;
    const sumX = (n * (n - 1)) / 2; // 0 + 1 + ... + (n-1)
    const sumY = validTemps.reduce((sum, t) => sum + t, 0);
    const sumXY = validTemps.reduce((sum, t, i) => sum + i * t, 0);
    const sumX2 = (n * (n - 1) * (2 * n - 1)) / 6; // 0^2 + 1^2 + ... + (n-1)^2
    
    const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
    return slope;
  },

  /**
   * 计算标准差
   */
  calculateStdDev(values) {
    if (!Array.isArray(values) || values.length === 0) return 0;
    
    const validValues = values.filter(v => v !== null && typeof v === 'number');
    if (validValues.length === 0) return 0;
    
    const mean = validValues.reduce((sum, v) => sum + v, 0) / validValues.length;
    const variance = validValues.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / validValues.length;
    return Math.sqrt(variance);
  },

  /**
   * 计算连续达标天数
   * @param {number[]} temps - 日均温数组
   * @param {number} threshold - 目标温度
   * @param {number} tolerance - 容差范围（±）
   * @param {string} direction - 'above' 或 'below'
   */
  countConsecutiveDays(temps, threshold, tolerance = 2, direction = 'above') {
    if (!Array.isArray(temps) || temps.length === 0) return 0;
    
    let count = 0;
    for (let i = temps.length - 1; i >= 0; i--) {
      const temp = temps[i];
      if (temp === null || typeof temp !== 'number') break;
      
      const inRange = direction === 'above' 
        ? temp >= threshold - tolerance
        : temp <= threshold + tolerance;
      
      if (inRange) {
        count++;
      } else {
        break;
      }
    }
    
    return count;
  },

  /**
   * 稳定性评分（0-100）
   * 
   * 组成：
   * - 连续达标天数：≥5天 60分，3-4天 40分，<3天 0分
   * - 温差波动：std <5°C +20分，5-8°C +10分，>8°C 0分
   * - 趋势一致性：一致且|slope|>0.5 +20分，一致但<0.5 +10分，不一致 0分
   */
  calculateStability(historicalAvgTemps, futureAvgTemps, ranges, threshold, season) {
    // 连续达标天数
    const allTemps = [...historicalAvgTemps, ...futureAvgTemps];
    const direction = season === 'spring' ? 'above' : 'below';
    const consecutiveDays = this.countConsecutiveDays(allTemps, threshold, 2, direction);
    
    let consecutiveScore = 0;
    if (consecutiveDays >= 5) {
      consecutiveScore = 60;
    } else if (consecutiveDays >= 3) {
      consecutiveScore = 40;
    } else {
      consecutiveScore = 0;
    }
    
    // 温差波动
    const rangeStd = this.calculateStdDev(ranges);
    let rangeScore = 0;
    if (rangeStd < 5) {
      rangeScore = 20;
    } else if (rangeStd <= 8) {
      rangeScore = 10;
    } else {
      rangeScore = 0;
    }
    
    // 趋势一致性
    const slope = this.calculateTrendSlope(allTemps);
    const expectedDirection = season === 'spring' ? 1 : -1; // 春季上升，秋季下降
    const isConsistent = (slope * expectedDirection) > 0;
    
    let trendScore = 0;
    if (isConsistent) {
      trendScore = Math.abs(slope) > 0.5 ? 20 : 10;
    } else {
      trendScore = 0;
    }
    
    return {
      total: consecutiveScore + rangeScore + trendScore,
      consecutive: consecutiveScore,
      range: rangeScore,
      trend: trendScore,
      consecutiveDays,
      rangeStd: parseFloat(rangeStd.toFixed(1)),
      slope: parseFloat(slope.toFixed(2))
    };
  },

  /**
   * 风险评分（0-100，越高越不稳定）
   * 
   * 组成：
   * - 预测温差：Δ>8°C 60分，5-8°C 30分，<5°C 10分
   * - 反向天数：≥2天 +40分，1天 +20分，0天 0分
   */
  assessRisk(futureAvgTemps, threshold, season) {
    if (futureAvgTemps.length === 0) {
      return { total: 50, tempChange: 25, reverseDays: 25, maxChange: 0, reverseDayCount: 0 };
    }
    
    // 预测温差（最大单日变化）
    let maxChange = 0;
    for (let i = 1; i < futureAvgTemps.length; i++) {
      const change = Math.abs(futureAvgTemps[i] - futureAvgTemps[i - 1]);
      if (change > maxChange) {
        maxChange = change;
      }
    }
    
    let tempChangeScore = 0;
    if (maxChange > 8) {
      tempChangeScore = 60;
    } else if (maxChange >= 5) {
      tempChangeScore = 30;
    } else {
      tempChangeScore = 10;
    }
    
    // 反向天数（温度回到"不该切换"的区间）
    const direction = season === 'spring' ? 'above' : 'below';
    let reverseDays = 0;
    
    for (const temp of futureAvgTemps) {
      const inWrongZone = direction === 'above'
        ? temp < threshold  // 春季切换后又低于阈值
        : temp > threshold;  // 秋季切换后又高于阈值
      
      if (inWrongZone) {
        reverseDays++;
      }
    }
    
    let reverseDaysScore = 0;
    if (reverseDays >= 2) {
      reverseDaysScore = 40;
    } else if (reverseDays === 1) {
      reverseDaysScore = 20;
    } else {
      reverseDaysScore = 0;
    }
    
    return {
      total: tempChangeScore + reverseDaysScore,
      tempChange: tempChangeScore,
      reverseDays: reverseDaysScore,
      maxChange: parseFloat(maxChange.toFixed(1)),
      reverseDayCount: reverseDays
    };
  },

  /**
   * 裁决逻辑
   */
  makeVerdict(stability, risk) {
    if (stability >= 70 && risk < 30) {
      return { code: 'switch_now', label: '现在切换', days: 0 };
    } else if (stability >= 50 && risk < 50) {
      return { code: 'wait', label: '再等 2-3 天', days: 3 };
    } else if (stability < 50 || risk >= 50) {
      return { code: 'transition', label: '过渡混穿', days: 5 };
    } else {
      return { code: 'keep', label: '保持现状', days: 0 };
    }
  },

  /**
   * 生成切换顺序
   * 
   * 春季换夏装：外套 → 裤装 → 上衣 → 内搭 → 鞋袜
   * 秋季换冬装：鞋袜 → 内搭 → 上衣 → 裤装 → 外套（相反顺序）
   */
  generateSwitchingSequence(season, wardrobe) {
    const springOrder = [
      { name: '外套', from: 'heavyWinter', to: 'transition', priority: 1 },
      { name: '裤装', from: 'lightWinter', to: 'transition', priority: 2 },
      { name: '上衣', from: 'lightWinter', to: 'lightSummer', priority: 3 },
      { name: '内搭', from: 'transition', to: 'lightSummer', priority: 4 },
      { name: '鞋袜', from: 'heavyWinter', to: 'lightSummer', priority: 5 }
    ];
    
    const autumnOrder = [
      { name: '鞋袜', from: 'lightSummer', to: 'heavyWinter', priority: 1 },
      { name: '内搭', from: 'lightSummer', to: 'transition', priority: 2 },
      { name: '上衣', from: 'lightSummer', to: 'lightWinter', priority: 3 },
      { name: '裤装', from: 'transition', to: 'lightWinter', priority: 4 },
      { name: '外套', from: 'transition', to: 'heavyWinter', priority: 5 }
    ];
    
    const order = season === 'spring' ? springOrder : autumnOrder;
    
    return order.map(item => ({
      ...item,
      count: wardrobe[item.from] || 0,
      estimatedMinutes: Math.ceil((wardrobe[item.from] || 0) / 2) * 5 // 每2件约5分钟
    }));
  },

  /**
   * 计算成本收益
   */
  calculateCostBenefit(verdict, switchingSequence, discomfortCostPerDay) {
    const switchingCost = switchingSequence.reduce((sum, item) => sum + item.estimatedMinutes, 0);
    
    // 根据裁决估算避免的不适天数
    let avoidedDays = 0;
    if (verdict.code === 'switch_now') {
      avoidedDays = 7; // 假设提前切换可避免7天不适
    } else if (verdict.code === 'wait') {
      avoidedDays = 4;
    } else if (verdict.code === 'transition') {
      avoidedDays = 2;
    }
    
    const discomfortCost = avoidedDays * discomfortCostPerDay;
    const netBenefit = discomfortCost - switchingCost / 10; // 分钟转换为可比单位
    
    return {
      switchingCost,
      avoidedDays,
      discomfortCost,
      netBenefit: parseFloat(netBenefit.toFixed(1))
    };
  },

  /**
   * 对比不同时机的方案
   */
  compareScenarios(stability, risk, verdict) {
    const scenarios = [];
    
    // 今天切换
    scenarios.push({
      timing: '今天切换',
      risk: risk.total,
      avoidedDays: verdict.code === 'switch_now' ? 7 : 5,
      description: `风险 ${risk.total}%，避免 ${verdict.code === 'switch_now' ? 7 : 5} 天不适`
    });
    
    // 等3天切换
    const wait3Risk = Math.max(0, risk.total - 15); // 假设等3天风险降低15%
    scenarios.push({
      timing: '等 3 天切换',
      risk: wait3Risk,
      avoidedDays: 4,
      description: `风险 ${wait3Risk}%，但多穿 3 天当前衣服`
    });
    
    // 已切换3天前
    const earlyRisk = Math.min(100, risk.total + 20); // 提前切换风险更高
    scenarios.push({
      timing: '3 天前已切换',
      risk: earlyRisk,
      avoidedDays: 10,
      description: `风险 ${earlyRisk}%，可能穿早了`
    });
    
    return scenarios;
  },

  /**
   * 主分析函数
   */
  analyze(input) {
    // 验证输入
    if (!input || !input.historical || !input.future || 
        input.historical.length === 0 || input.future.length === 0) {
      throw new Error('缺少必要的温度数据');
    }
    
    const { historical, future, threshold, season, wardrobe, discomfortCostPerDay = 5 } = input;
    
    // 计算日均温
    const historicalAvgTemps = historical.map(d => this.calculateDailyAvg(d.max, d.min));
    const futureAvgTemps = future.map(d => this.calculateDailyAvg(d.max, d.min));
    
    // 计算昼夜温差
    const ranges = [...historical, ...future].map(d => this.calculateDailyRange(d.max, d.min));
    
    // 稳定性评分
    const stabilityResult = this.calculateStability(
      historicalAvgTemps,
      futureAvgTemps,
      ranges,
      threshold,
      season
    );
    
    // 风险评分
    const riskResult = this.assessRisk(futureAvgTemps, threshold, season);
    
    // 裁决
    const verdict = this.makeVerdict(stabilityResult.total, riskResult.total);
    
    // 切换顺序
    const switchingSequence = this.generateSwitchingSequence(season, wardrobe);
    
    // 成本收益
    const costBenefit = this.calculateCostBenefit(verdict, switchingSequence, discomfortCostPerDay);
    
    // 方案对比
    const scenarios = this.compareScenarios(stabilityResult, riskResult, verdict);
    
    return {
      stability: stabilityResult,
      risk: riskResult,
      verdict,
      switchingSequence,
      costBenefit,
      scenarios,
      temperatures: {
        historical: historicalAvgTemps,
        future: futureAvgTemps
      }
    };
  }
};

// Node.js 环境导出
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { AppCore };
}
