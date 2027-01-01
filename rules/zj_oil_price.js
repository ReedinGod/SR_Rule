/**
 * 浙江中石化今日油价 & 下次调价倒计时 (Quantumult X 定时任务脚本)
 * 数据来源：中国石化官方接口 (https://cx.sinopecsales.com/yjkqiantai/)
 *
 * Quantumult X [task_local] 配置示例（每天 08:30 运行）：
 * 30 8 * * * zj_oil_price.js, tag=浙江今日油价, enabled=true
 */

const PROVINCE_ID = "33"; // 33 = 浙江
const SWITCH_URL = "https://cx.sinopecsales.com/yjkqiantai/data/switchProvince";
const HISTORY_URL = "https://cx.sinopecsales.com/yjkqiantai/data/initOilPrice";

const COMMON_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
  Accept: "application/json, text/plain, */*",
  Referer: "https://cx.sinopecsales.com/yjkqiantai/core/main",
};

function extractCookies(headers) {
  if (!headers) return "";
  const raw = headers["Set-Cookie"] || headers["set-cookie"] || "";
  const list = Array.isArray(raw)
    ? raw
    : String(raw).split(/,(?=\s*[A-Za-z0-9_\-]+=)/);
  const pairs = [];
  for (let i = 0; i < list.length; i++) {
    const first = list[i].split(";")[0].trim();
    if (first && first.indexOf("=") !== -1) {
      pairs.push(first);
    }
  }
  return pairs.join("; ");
}

function formatStatus(val) {
  if (val === undefined || val === null || Number(val) === 0) return "";
  const num = Number(val);
  return num > 0 ? " (↑" + num.toFixed(2) + ")" : " (↓" + Math.abs(num).toFixed(2) + ")";
}

function calcCountdown(endTimeStr) {
  if (!endTimeStr) return "未知";
  const normalized = endTimeStr.replace(/-/g, "/");
  const endDate = new Date(normalized);
  if (isNaN(endDate.getTime())) return endTimeStr;

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const endDayStart = new Date(
    endDate.getFullYear(),
    endDate.getMonth(),
    endDate.getDate()
  );
  const diffDays = Math.round((endDayStart - todayStart) / 86400000);

  const month = endDate.getMonth() + 1;
  const day = endDate.getDate();
  const dateLabel = month + "月" + day + "日 24:00";

  if (diffDays > 0) {
    return "还有 " + diffDays + " 天（" + dateLabel + "）";
  } else if (diffDays === 0) {
    return "就在今晚！（" + dateLabel + "）";
  } else {
    return "调价窗口已到（待官方更新）";
  }
}

async function main() {
  console.log("开始获取浙江中石化油价...");
  try {
    const switchHeaders = Object.assign({}, COMMON_HEADERS, {
      "Content-Type": "application/json",
    });

    const switchResp = await $task.fetch({
      url: SWITCH_URL,
      method: "POST",
      headers: switchHeaders,
      body: JSON.stringify({ provinceId: PROVINCE_ID }),
    });

    console.log("switchProvince 状态码: " + switchResp.statusCode);
    const switchJson = JSON.parse(switchResp.body || "{}");
    const current =
      switchJson && switchJson.data && switchJson.data.provinceData;
    if (!current) {
      throw new Error("未获取到浙江当前油价数据，返回: " + (switchResp.body || "空"));
    }

    const cookieHeader = extractCookies(switchResp.headers);

    let endTimeStr = "";
    try {
      const historyHeaders = Object.assign({}, COMMON_HEADERS);
      if (cookieHeader) {
        historyHeaders.Cookie = cookieHeader;
      }
      const historyResp = await $task.fetch({
        url: HISTORY_URL,
        method: "GET",
        headers: historyHeaders,
      });
      console.log("initOilPrice 状态码: " + historyResp.statusCode);
      const historyJson = JSON.parse(historyResp.body || "{}");
      const list =
        historyJson && historyJson.data && historyJson.data.provinceData;
      if (Array.isArray(list) && list.length > 0) {
        endTimeStr = list[0].END_TIME || "";
      }
    } catch (e) {
      console.log("获取调价时间失败: " + e.message);
    }

    const countdownText = calcCountdown(endTimeStr);

    const lines = [
      "92# 汽油：" + Number(current.GAS_92).toFixed(2) + " 元/升" + formatStatus(current.GAS_92_STATUS),
      "95# 汽油：" + Number(current.GAS_95).toFixed(2) + " 元/升" + formatStatus(current.GAS_95_STATUS),
      current.AIPAO_GAS_98
        ? "爱跑 98#：" + Number(current.AIPAO_GAS_98).toFixed(2) + " 元/升" + formatStatus(current.AIPAO_GAS_98_STATUS)
        : null,
      "0# 柴油：" + Number(current.CHECHAI_0).toFixed(2) + " 元/升" + formatStatus(current.CHECHAI_0_STATUS),
    ].filter(Boolean);

    const title = "⛽ 浙江今日油价（中石化）";
    const subtitle = "⏳ 下次调价：" + countdownText;
    const body = lines.join("\n");

    console.log(title + "\n" + subtitle + "\n" + body);
    $notify(title, subtitle, body);
  } catch (err) {
    const msg = String(err && err.message ? err.message : err);
    console.log("执行出错: " + msg);
    $notify("⛽ 浙江油价获取失败", "", msg);
  } finally {
    $done();
  }
}

main();
