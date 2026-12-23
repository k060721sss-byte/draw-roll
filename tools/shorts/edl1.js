// 1편 "네모 바퀴로 집까지 500m" 장면표. ride의 parts = [[시작 스텝, 끝 스텝, 배속], ...] (게임 1초 = 60스텝)
const A = "AwAAAABnXQIAeQOHAwACN0CwQIAFV2YLWhcPYxpXZoAFiWCKFNcU1mGJYA", B = "AwAAAACRggIAegkgAwAFOkDFQMVoOmg6QIAFV2ETVx0TYR1XYYAF6hvlX6BapRbqGw";
const C = "AwAAAACDVwMdEh4RH14DAAI3PMI8gAUZTiMdVCZLWBlOgAW0GuMs0FuhSLQa", D = "AwAAAACOVwMawxy6Hc4DAAIuPMc8gAVQKT9dDEwdGFApgAXZGOlMtVylKNkY";
// caps: [시작초, 끝초, 글, 강조색(없으면 흰색)]
window.EDL = [
  { t: "ride", code: A, no: 1, parts: [[112, 240, 1.1]], caps: [[0, 1.0, "바퀴를 네모로 그렸더니"], [1.0, 9, "출발하자마자 뒤집힘", "r"]] },
  { t: "ride", code: A, no: 1, parts: [[600, 700, 1.5]], caps: [[0, 9, "근데 계속 감"]] },
  { t: "ride", code: A, no: 1, parts: [[990, 1040, 1], [1040, 1066, 0.4], [1066, 1100, 1]], caps: [[0, 0.8, "근데 계속 감"], [0.85, 9, "기사님 먼저 퇴근", "y"]] },
  { t: "draw", code: B, no: 2, dur: 2.2, caps: [[0, 1.1, "바퀴는 안 바꿉니다"], [1.1, 9, "자존심이라서요", "y"]] },
  { t: "ride", code: B, no: 2, parts: [[3500, 3718, 1.5], [3718, 3744, 0.4], [3744, 3774, 1]], circle: 2.6, caps: [[0, 1.2, "오, 잘 가는데?"], [1.2, 2.4, "어… 천장이 낮은데"], [2.5, 9, "이번엔 천장", "r"]] },
  { t: "draw", code: C, no: 3, dur: 2.1, caps: [[0, 1.05, "차를 낮췄습니다"], [1.05, 9, "바퀴는 네모", "y"]] },
  { t: "ride", code: C, no: 3, parts: [[2700, 2880, 2]], caps: [[0, 9, "천장 통과!"]] },
  { t: "ride", code: C, no: 3, parts: [[4705, 4905, 2]], caps: [[0, 9, "상자도 통과!"]] },
  { t: "ride", code: C, no: 3, parts: [[8015, 8250, 1.5], [8250, 8330, 1]], mute: 2.7, caps: [[0, 1.5, "마지막 산인데"], [1.5, 2.6, "어… 어?"], [2.7, 9, "집까지 27m", "r"]] },
  { t: "draw", code: D, no: 4, dur: 2, caps: [[0, 1, "바퀴만 살짝 키웁니다"], [1, 9, "여전히 네모", "y"]] },
  { t: "ride", code: D, no: 4, parts: [[7340, 7440, 1.5]], caps: [[0, 9, "발로 차서라도 간다"]] },
  { t: "ride", code: D, no: 4, home: 1, parts: [[7530, 7625, 1], [7625, 7690, 0.8], [7690, 8089, 2], [8089, 8150, 1]], caps: [[0, 1.45, "또 여기야?", "r"], [1.55, 2.9, "마지막 발차기!", "y"], [2.95, 6.1, "넘었다…!"], [6.2, 9, "진짜 왔습니다", "y"]] },
  { t: "card", code: D, no: 4, dur: 2.9, big: "134.8초", caps: [[0, 9, "다음 바퀴 모양은?\n댓글로 정해주세요", "y"]] },
];
