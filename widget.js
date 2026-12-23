// 시프티 페이지 안에서 실행. 호스트(Program.cs)에 창 모드를 알린다:
//   compact   : [시계·날짜 | 근무 토글] 카드 (완료 알림은 날짜 자리에 잠깐 표시)
//   popup:<h> : 카드 아래로 출퇴근 확인창·오류창을 이어 붙여 표시 (h = 전체 높이)
//   full      : 로그인·큰 양식 등은 원래 시프티 화면
(function () {
  if (window.__sftWidget) return;
  window.__sftWidget = true;

  var CARD_H = 64;              // Program.cs CompactSize 높이와 같아야 함
  var FULL_H = 640;             // Program.cs FullSize 높이(창 최대 높이)와 같아야 함

  var W = 'html.sft-widget ', P = 'html.sft-popup ', BTN = W + 'sft-clock-in-out-button ';
  // 한글·숫자 모두 Pretendard로 통일 (PC에 없으니 CDN에서. 오프라인이면 맑은 고딕으로 대체)
  var FONT_CSS = 'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css';
  var FONT = '"Pretendard Variable", "Pretendard", "Segoe UI Variable Display", "Segoe UI", "Malgun Gothic", sans-serif';
  var GREEN = '#16a34a', DARK = '#1f2937'; // 초록 = 근무(켜짐)·출근, 진회색 = 퇴근
  var css =
    W + 'body * { visibility: hidden !important; }' +
    W + 'body { overflow: hidden !important; background: #fff !important; }' +

    // ── 카드 (compact·popup 공통) ──
    // 좁은 화면에서 시프티가 토글 부모에 scale을 걸어 fixed 위치가 틀어지고, 상단메뉴(z-index 99)가 바 뒤로 깔림 → 해제
    W + 'body *:has(sft-clock-in-out-button) { scale: none !important; transform: none !important; filter: none !important; contain: none !important; will-change: auto !important; z-index: 2147483647 !important; }' +
    W + '#sft-widget-bar, ' + W + '#sft-widget-bar *, ' + W + 'sft-clock-in-out-button, ' + BTN + '* { visibility: visible !important; }' +
    '#sft-widget-bar { display: none; }' +
    // 카드는 창 높이와 무관하게 항상 위 64px 고정 → 창이 늘었다 줄 때 내용이 움직이지 않음(깜빡임 방지)
    W + '#sft-widget-bar { display: flex !important; flex-direction: column; justify-content: center; gap: 1px; position: fixed; top: 0; left: 0; right: 0; height: ' + CARD_H + 'px;' +
    ' padding-left: 18px; background: #fff; font-family: ' + FONT + '; z-index: 2147483646; white-space: nowrap; user-select: none; }' +
    '#sft-widget-bar .sft-w-time { font-size: 24px; font-weight: 600; line-height: 1.1; letter-spacing: -0.5px; color: #111827; font-variant-numeric: tabular-nums; }' +
    '#sft-widget-bar .sft-w-date { font-size: 12px; line-height: 1.3; color: #6b7280; max-width: 165px; overflow: hidden; text-overflow: ellipsis; }' +
    '#sft-widget-bar.sft-w-ok .sft-w-date { color: #15803d; font-weight: 600; }' +
    '#sft-widget-bar.sft-w-bad .sft-w-date { color: #dc2626; font-weight: 600; }' +
    W + 'sft-clock-in-out-button { position: fixed !important; top: 0 !important; height: ' + CARD_H + 'px !important; right: 16px !important;' +
    ' display: flex !important; align-items: center; z-index: 2147483647; font-family: ' + FONT + '; user-select: none; }' +
    // 라벨은 시프티 원래대로 항상 '근무중', 켜짐 초록 / 꺼짐 회색
    BTN + '.sft-name { margin-right: 10px !important; font-size: 13px; font-weight: 600; color: #9ca3af; transition: color .2s; }' +
    BTN + '.sft-name.sft-is-working { color: #15803d; }' +
    BTN + 'label.sft-switch { width: 46px; height: 26px; }' +
    BTN + 'span.sft-slider { border: none !important; background: #d1d5db; transition: background .2s, filter .2s; }' +
    BTN + 'span.sft-slider::before { width: 20px; height: 20px; left: 3px; bottom: 3px; background: #fff !important;' +
    ' box-shadow: 0 1px 3px rgba(0,0,0,.25); transition: transform .2s ease; }' +
    BTN + '.sft-checked span.sft-slider { background: #22c55e; }' +
    BTN + '.sft-checked span.sft-slider::before { transform: translateX(20px); }' +
    BTN + 'label.sft-switch:hover span.sft-slider { filter: brightness(.94); }' +
    // 카드 아무 데나 잡고 끌면 창 이동, 스위치만 제외
    W + '#sft-widget-bar, ' + W + 'sft-clock-in-out-button { -webkit-app-region: drag; app-region: drag; }' +
    BTN + 'label.sft-switch { -webkit-app-region: no-drag; app-region: no-drag; }' +

    // ── 팝업: 카드는 위에 그대로, 그 아래로 확인창(.modal)·오류창(swal2)을 카드와 같은 스타일로 ──
    // 카드와 확인창 사이엔 구분선 없이 한 장으로 (선이 있으면 창 밑에 창이 붙은 것처럼 보임)
    P + 'sft-clock-in-out-button { pointer-events: none !important; }' + // 확인창 떠 있는 동안 토글 중복 클릭 방지
    P + '#sft-widget-bar, ' + P + 'sft-clock-in-out-button { -webkit-app-region: no-drag; app-region: no-drag; }' +
    // 확인창 열림 애니메이션(0.3초) 중엔 Bootstrap이 닫기를 무시함 → 위젯이 바로 [출근하기]를 누르면 출근은 되고 창이 안 닫혀 5초 뒤 드러남. 숨겨진 채(compact)일 때도 꺼 둠
    W + '.modal-dialog { transition: none !important; }' +
    P + '.modal, ' + P + '.modal *, ' + P + '.swal2-container, ' + P + '.swal2-container * { visibility: visible !important; }' +
    P + '.modal { top: ' + CARD_H + 'px !important; height: calc(100% - ' + CARD_H + 'px) !important; padding: 0 !important; overflow: hidden !important; }' +
    // 시프티가 출퇴근 확인창에 min-width: 400px를 걸어 둠 → 카드 폭에 맞춤
    P + '.modal-dialog { margin: 0 !important; max-width: none !important; min-width: 0 !important; width: 100% !important; min-height: 0 !important;' +
    ' align-items: flex-start !important; transform: none !important; }' +
    // 창 최대 높이를 넘으면(장소가 아주 많을 때) 제목·버튼은 두고 본문(장소 칩)만 스크롤
    P + '.modal-content { max-height: ' + (FULL_H - CARD_H) + 'px; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; background: #fff !important; font-family: ' + FONT + '; }' +
    P + '.modal-header { border-bottom: 0 !important; padding: 14px 18px 0 !important; }' +
    P + '.modal-header .close { display: none !important; }' +
    P + '.modal-title { font-size: 15px !important; font-weight: 600 !important; letter-spacing: -0.2px; color: #111827 !important; margin: 0 !important; }' +
    // 한글은 낱말 중간에서 줄을 바꾸지 않고(keep-all), 마지막 줄에 한 낱말만 남지 않게(pretty)
    P + '.modal-body { padding: 10px 18px 0 !important; font-size: 13px; color: #374151; min-height: 0; overflow-y: auto; word-break: keep-all; text-wrap: pretty; }' +
    P + '.modal-body::-webkit-scrollbar { width: 6px; }' +
    P + '.modal-body::-webkit-scrollbar-thumb { background: #d1d5db; border-radius: 3px; }' +
    P + '.modal-body p { margin: 0 0 6px !important; }' +
    P + '.modal-footer { display: grid !important; grid-template-columns: 1fr 1fr; gap: 8px; border-top: 0 !important; padding: 14px 18px 16px !important; }' +
    P + '.modal-footer > * { margin: 0 !important; width: 100% !important; min-width: 0 !important; }' +
    P + '.modal .btn { border-radius: 8px !important; font-size: 14px !important; font-weight: 600 !important; padding: 8px 0 !important; line-height: 1.4 !important; box-shadow: none !important; }' +
    P + '.modal .btn-primary { background: ' + GREEN + ' !important; border-color: ' + GREEN + ' !important; color: #fff !important; }' +
    P + '.modal .btn-primary:hover { background: #15803d !important; }' +
    P + '.sft-w-out .btn-primary { background: ' + DARK + ' !important; border-color: ' + DARK + ' !important; }' +
    P + '.sft-w-out .btn-primary:hover { background: #111827 !important; }' +
    P + '.modal .btn-tertiary, ' + P + '.modal .btn-secondary { background: #f3f4f6 !important; border-color: #f3f4f6 !important; color: #374151 !important; }' +
    // 출근·퇴근 장소(처음 한 번 물어볼 때만 보임): 카드 톤의 칩
    P + '.modal .sft-clock-out-area, ' + P + '.modal .sft-description { font-size: 12px; color: #6b7280; }' +
    P + '.modal .sft-radio-container, ' + P + '.modal .sft-step-container { display: flex !important; flex-wrap: wrap; gap: 6px; margin: 0 !important; }' +
    P + '.modal .sft-step-container > p { flex-basis: 100%; margin: 0 !important; font-size: 12px; color: #6b7280; }' +
    P + '.modal .sft-radio-label { display: inline-flex !important; align-items: center; margin: 0 !important; padding: 5px 10px; border: 1px solid #e5e7eb; border-radius: 8px; font-size: 13px; color: #374151; cursor: pointer; }' +
    P + '.modal .sft-radio-label:has(input:checked) { border-color: ' + GREEN + '; background: #f0fdf4; color: #15803d; font-weight: 600; }' +
    P + '.modal .sft-radio-label input { position: absolute !important; opacity: 0 !important; pointer-events: none; }' +
    P + '.modal .sft-radio-label span { margin: 0 !important; }' +
    // 오류창: 카드 바로 아래에 붙임 (전엔 높이가 창 전체라 가운데 정렬된 창이 아래로 밀려 버튼이 잘렸음)
    P + '.swal2-container { display: block !important; top: ' + CARD_H + 'px !important; bottom: 0 !important; height: auto !important; padding: 0 !important; background: transparent !important; }' +
    P + '.swal2-popup { width: 100% !important; margin: 0 !important; padding: 14px 18px 16px !important; border-radius: 0 !important; animation: none !important; font-family: ' + FONT + '; }' +
    P + '.swal2-modal::before { display: none !important; }' + // 시프티의 오류창 위 빨간 띠 → 대신 문구를 빨간 글씨로
    P + '.sft-error-alert .swal2-html-container { color: #dc2626 !important; }' +
    P + '.swal2-icon { display: none !important; }' +
    P + '.swal2-title { font-size: 15px !important; font-weight: 600 !important; text-align: left !important; color: #111827 !important; margin: 0 0 6px !important; padding: 0 !important; }' +
    P + '.swal2-html-container { font-size: 13px !important; text-align: left !important; color: #374151 !important; margin: 0 !important; padding: 0 !important; word-break: keep-all; text-wrap: pretty; }' +
    P + '.swal2-actions { display: grid !important; grid-template-columns: 1fr; gap: 8px; width: 100%; margin: 14px 0 0 !important; }' +
    P + '.swal2-styled { margin: 0 !important; border-radius: 8px !important; font-size: 14px !important; font-weight: 600 !important; padding: 8px 0 !important; box-shadow: none !important; }' +
    // 오류·안내창의 [확인]은 닫기 버튼이라 진회색 (시프티 btn-danger의 빨간 테두리·최소 폭도 해제)
    P + '.swal2-confirm { background: ' + DARK + ' !important; border-color: ' + DARK + ' !important; min-width: 0 !important; width: 100% !important; }' +
    // 확인창(장소 1곳일 때 시프티의 "지금 출근하시겠습니까? 근무일정: …"): [취소] 왼쪽 회색, 주 버튼 오른쪽 (출근이면 초록)
    P + '.swal2-html-container h3 { font-size: 15px !important; font-weight: 600 !important; color: #111827 !important; margin: 0 0 4px !important; }' +
    P + '.swal2-html-container h3 b { font-weight: inherit; }' +
    P + '.swal2-cancel { order: -1; background: #f3f4f6 !important; color: #374151 !important; border: 0 !important; min-width: 0 !important; width: 100% !important; }' +
    P + '.sft-w-in .swal2-confirm { background: ' + GREEN + ' !important; border-color: ' + GREEN + ' !important; }' +
    // 버튼이 둘이면(확인창의 [취소], 오류창의 [근무일정 생성 요청]) 같은 폭 두 칸
    P + '.swal2-actions:has(#sft-w-open-web), ' + P + '.swal2-actions:has(.swal2-cancel[style*="inline-block"]) { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }' +
    P + '#sft-w-open-web { background: #f3f4f6 !important; color: #374151 !important; border: 0 !important; min-width: 0 !important; width: 100% !important; }';

  var DAYS = '일월화수목금토', last = '', t0 = Date.now();
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  // 다른 곳(시프티 웹·앱)에서 만든 근무일정이나 찍은 출퇴근을 바로 반영: 위젯에 마우스를 올리면(20초에 한 번)
  // 시프티 상단 새로고침 버튼으로 데이터만 다시 받음 (페이지는 다시 안 불러옴). 확인창이 떠 있을 땐 안 함
  var lastRefresh = Date.now();
  function refreshData(force) {
    if (!force && Date.now() - lastRefresh < 20000) return;
    if (editing || document.querySelector('.modal.show')) return; // 근무일정 수정 요청 양식을 쓰는 중엔 안 함
    var icon = document.querySelector('sft-company-staff-top-nav .fa-sync-alt');
    var btn = icon && icon.closest('a, button');
    if (!btn) return;
    lastRefresh = Date.now();
    btn.click();
  }
  document.addEventListener('mouseover', function () { refreshData(false); }, true);
  window.addEventListener('focus', function () { refreshData(false); });

  // "출근 가능한 일정이 없습니다" 오류(시프티 정책: 근무일정이 있어야 출근): [근무일정 생성 요청](브라우저에서 시프티 근무일정 화면)을 붙이고,
  // 바로 새로고침해서 방금 다른 곳에서 만든 일정이면 다음 클릭에 출근되게 함
  // 오류·안내 문구는 문장마다 줄을 바꿈 (좁은 카드에서 "시도해 / 주세요"처럼 끊기지 않게).
  // 글자만 있는 문구만: 제목·굵은 글씨가 섞인 출근 확인창이나 <br>로 이미 줄을 나눈 문구는 그대로
  function breakSentences(el) {
    if (!el || el.children.length || !/[.!?]\s+\S/.test(el.textContent)) return;
    el.textContent = el.textContent.trim().replace(/([.!?])\s+/g, '$1\n');
    el.style.whiteSpace = 'pre-line';
  }
  var NO_SHIFT = /출근 가능한 일정이 없습니다|no available shift/i;
  function enhanceNoShift(popup) {
    if (!popup || popup.querySelector('#sft-w-open-web') || !NO_SHIFT.test(popup.textContent)) return;
    var actions = popup.querySelector('.swal2-actions');
    if (!actions) return;
    refreshData(true);
    var b = document.createElement('button');
    b.type = 'button';
    b.id = 'sft-w-open-web';
    b.className = 'swal2-styled';
    b.textContent = '근무일정 생성 요청'; // 시프티 화면의 버튼 이름과 같게
    b.addEventListener('click', function () {
      if (window.chrome && window.chrome.webview) window.chrome.webview.postMessage('open:' + location.origin + location.pathname);
      if (window.Swal) window.Swal.close();
    });
    actions.insertBefore(b, actions.firstChild);
  }

  // ── 토글 한 번으로 출퇴근 ──
  // 직접 토글을 누른 직후(8초 안) 시프티가 띄우는 일반 확인창은 위젯이 대신 [출근하기]/[퇴근하기]를 누름 (처리는 시프티가 함).
  // 출근: 항상. 퇴근: 오늘 근무일정이 모두 끝났을 때만 (일찍 퇴근하거나 일정을 확실히 못 읽으면 확인창을 보여줌)
  // 장소: 1곳이면 그곳, 여러 곳이면 기억한 장소. 기억이 없거나 목록에 없으면 그때만 칩으로 물어보고 고른 장소를 기억.
  // 오류·회사 안내 문구·조기 퇴근 수정 요청 같은 다른 창은 대신 누르지 않고 그대로 보여줌
  var AREA_KEY = 'sftWidgetArea'; // Program.cs AreaKey와 같아야 함 (트레이 '출퇴근 장소 다시 고르기'가 지움)
  var AREA_MODALS = ['SFT-CLOCK-OUT-MODAL', 'SFT-SELECT-AREA-MODAL-FOR-CLOCK-IN-OUT']; // 퇴근 확인창, 출퇴근 장소 선택 창
  var CLOCK_IN_CONFIRM = /^지금 출근하시겠습니까\?/; // 장소 1곳일 때 시프티의 출근 확인 문구
  var AUTO_MS = 8000, WAIT_MS = 4000, SUBMIT_MS = 5000;
  var toggleAt = 0;
  function savedArea() { try { return localStorage.getItem(AREA_KEY); } catch (e) { return null; } }
  function recentlySubmitted(el) { return Date.now() - (el.__sftSubmittedAt || 0) < SUBMIT_MS; }
  // 오늘 근무일정이 모두 끝났는지: 위젯 안 시프티 스케줄 화면의 달력에서 오늘 칸("HH:MM - HH:MM")을 읽어 판단.
  // 달력을 못 찾거나, 오늘 칸 날짜가 실제 오늘이 아니거나(자정 지남), 못 읽은 일정이 있으면 false → 확인창 (안전한 쪽)
  function parseShift(text) { // "08:00 - 17:00" → 분 단위 { start, end }
    var m = text.match(/(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})/);
    return m ? { start: +m[1] * 60 + +m[2], end: +m[3] * 60 + +m[4] } : null;
  }
  function shiftsOf(cell) {
    return [].map.call(cell.querySelectorAll('.sft-shift .sft-shift-time'), function (el) { return parseShift(el.textContent); });
  }
  function todayCell() { // 달력의 오늘 칸. 없거나 칸 날짜가 실제 오늘이 아니면(자정 지남) null
    var cell = document.querySelector('sft-staff-month-scheduler-calendar .sft-day.sft-today');
    var date = cell && cell.querySelector('.sft-shift-cell-date'), dm = date && date.textContent.match(/(\d{1,2})\s*$/); // "5" 또는 "11/1"
    return dm && +dm[1] === new Date().getDate() ? cell : null;
  }
  function todaysShiftsAllOver() {
    var days = [].slice.call(document.querySelectorAll('sft-staff-month-scheduler-calendar .sft-day'));
    var cell = todayCell(), i = days.indexOf(cell);
    if (i < 1) return false; // 달력·어제 칸이 없거나 오늘 칸 날짜가 다름
    var now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes();
    var today = shiftsOf(cell), yesterday = shiftsOf(days[i - 1]);
    if (today.concat(yesterday).indexOf(null) >= 0) return false;
    // 오늘 일정은 끝 시간까지(자정 넘는 일정은 아직 안 끝남), 어제 시작해 자정 넘은 일정은 오늘 끝 시간까지
    var ends = today.map(function (s) { return s.end > s.start ? s.end : Infinity; })
      .concat(yesterday.filter(function (s) { return s.end <= s.start; }).map(function (s) { return s.end; }));
    return ends.length > 0 && ends.every(function (e) { return nowMin >= e; });
  }
  function pickArea(labels) { // 1곳이면 그곳, 여러 곳이면 기억한 장소 (없으면 null)
    var saved = savedArea();
    return labels.length === 1 ? labels[0] : saved && [].filter.call(labels, function (l) { return l.textContent.trim() === saved; })[0] || null;
  }
  function select(label) { // 시프티(Angular) 클릭 핸들러로 장소 선택 반영
    var input = label.querySelector('input[type=radio]');
    if (input && !input.checked) input.click();
  }
  // 위젯이 대신 처리하면 true (창은 안 보여줌), 사용자에게 보여줘야 하면 false
  function autoConfirmModal(modal) {
    if (recentlySubmitted(modal)) return true; // 눌러 둔 뒤 시프티가 처리 중
    if (AREA_MODALS.indexOf(modal.tagName) < 0) return false;
    var labels = modal.querySelectorAll('.sft-radio-label'), primary = modal.querySelector('.modal-footer .btn-primary');
    var text = primary ? primary.textContent : '', clockIn = text.indexOf('출근') >= 0, clockOut = text.indexOf('퇴근') >= 0;
    if (!clockIn && !(clockOut && todaysShiftsAllOver()) || Date.now() - toggleAt > AUTO_MS) {
      // 보여주는 경우(일찍 퇴근 등): 기억한 장소를 한 번만 미리 골라 둠 (사용자가 바꾸면 그대로)
      var mine = labels.length && pickArea(labels);
      if (mine && !modal.__sftPreselected) { modal.__sftPreselected = true; select(mine); }
      return false;
    }
    if (!labels.length) return Date.now() - toggleAt < WAIT_MS; // 장소 목록(IP 확인)을 불러오는 중이면 잠깐 기다림
    var pick = pickArea(labels);
    if (!pick) return false; // 처음이거나 근무지가 바뀜 → 물어봄
    select(pick);
    toggleAt = 0;
    modal.__sftSubmittedAt = Date.now();
    setTimeout(function () { primary.click(); }, 50); // 장소 선택이 반영된 뒤 누름
    return true;
  }
  function autoConfirmSwal(popup) {
    if (recentlySubmitted(popup)) return true;
    if (Date.now() - toggleAt > AUTO_MS) return false;
    var text = popup.querySelector('.swal2-html-container'), btn = popup.querySelector('.swal2-confirm');
    if (!text || !btn || !CLOCK_IN_CONFIRM.test(text.textContent.trim())) return false; // 오류·회사 안내 문구는 그대로 보여줌
    toggleAt = 0;
    popup.__sftSubmittedAt = Date.now();
    btn.click();
    return true;
  }
  // 토글 중복 클릭 막기: 시프티는 출근 토글만 2초 throttle하고 퇴근 토글은 누를 때마다 퇴근 확인창을 하나씩 새로 만듦.
  // 위젯이 확인창을 숨긴 채 대신 처리하는 동안(compact)엔 토글이 그대로 눌려서, 두 번 누르면 첫 창으로 퇴근된 뒤
  // 두 번째 창(장소·[퇴근하기])이 남아 드러남. 직전 토글 2초 안이거나 확인창·알림창이 떠 있는 동안의 토글은 버림
  var TOGGLE_GUARD_MS = 2000, lastToggle = 0;
  function clockBusy() {
    return editing || Date.now() - lastToggle < TOGGLE_GUARD_MS || !!document.querySelector('.modal.show') ||
      document.body.classList.contains('swal2-shown') || document.documentElement.classList.contains('swal2-shown');
  }
  document.addEventListener('click', function (e) {
    if (!e.target.closest) return;
    if (e.target.closest('sft-clock-in-out-button label.sft-switch')) {
      if (clockBusy()) { e.preventDefault(); e.stopPropagation(); return; } // 캡처 단계에서 막아 시프티 핸들러까지 안 감
      lastToggle = toggleAt = Date.now();
      return;
    }
    // 물어본 장소를 고르고 [출근하기]/[퇴근하기]를 누르면 기억 (장소가 1곳뿐이면 기억을 건드리지 않음)
    var btn = e.target.closest('.modal.show .modal-footer .btn-primary'), modal = btn && btn.closest('.modal');
    if (!modal || AREA_MODALS.indexOf(modal.tagName) < 0 || modal.querySelectorAll('.sft-radio-label').length < 2) return;
    var checked = modal.querySelector('.sft-radio-label input:checked');
    if (checked) try { localStorage.setItem(AREA_KEY, checked.closest('.sft-radio-label').textContent.trim()); } catch (err) { }
  }, true);

  // ── 늦게 퇴근하면 근무일정 수정 ──
  // 시프티 완료 문구 "퇴근했습니다. (17:07)"의 시각이 오늘 근무일정 끝보다 늦으면 "근무일정도 수정하시겠습니까?"를 묻고,
  // [수정하기]를 누르면 끝 시간을 퇴근 시각으로 바꾸는 '근무일정 수정 요청'을 대신 보냄 (승인 없이 바로 반영되는 회사).
  // 끝 시간은 시프티 입력칸이 10분 단위로 맞춤(17:03 → 17:00, 17:07 → 17:10). 원래 끝 시간과 같아지면 [다음]이 꺼져 있어 묻지 않음.
  // 순서: 달력의 오늘 일정 → [수정 요청 ▾] 단일 근무일정 수정 → 끝 시간 입력 → (확인창) → [다음: 승인권자 선택] → [보내기]
  // (요청 사유·승인권자·참조자는 안 넣음. 단일 수정은 사유가 선택). 확인창 말고는 카드만 보임
  // shortcut: 오늘 일정이 하나이고 자정을 넘지 않을 때만, 하루 일정이 여럿이거나 야간 근무가 생기면 대상 일정 고르는 규칙 추가
  var editing = false, note = null; // note: 카드 날짜 자리에 잠깐 띄울 결과 { text, cls, until }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  async function waitFor(fn, ms) { // fn()이 값을 줄 때까지 기다림 (기본 10초, 넘으면 실패)
    var end = Date.now() + (ms || 10000), v;
    while (!(v = fn())) { if (Date.now() > end) throw new Error('timeout'); await sleep(200); }
    return v;
  }
  function byText(sel, text) { return [].find.call(document.querySelectorAll(sel), function (e) { return e.textContent.trim() === text; }); }
  function setTime(input, v) { // 시프티 시간 입력칸에 직접 친 것처럼 (blur 때 시프티가 10분 단위로 맞춤)
    input.focus();
    input.value = v;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    input.blur();
    input.dispatchEvent(new Event('blur'));
  }
  function lateShift(min) { // 오늘 일정이 하나이고 퇴근 시각(min, 분)이 그 끝보다 늦으면 그 일정
    var cell = todayCell(), s = cell ? shiftsOf(cell) : [];
    return s.length === 1 && s[0] && s[0].end > s[0].start && min > s[0].end ? s[0] : null;
  }
  var ASK_ID = 'sft-w-ask';
  function askEdit() { // 퇴근 확인창과 같은 모양으로 카드 아래에 묻고 누른 버튼을 기다림 ([수정하기] → true, [닫기] → false)
    return new Promise(function (resolve) {
      var m = document.createElement('div');
      m.id = ASK_ID;
      m.className = 'modal fade show';
      m.style.display = 'block';
      m.innerHTML = '<div class="modal-dialog modal-sm"><div class="modal-content"><div class="modal-header"><h4 class="modal-title"></h4></div>' +
        '<div class="modal-footer"><button type="button" class="btn btn-lg btn-tertiary">닫기</button><button type="button" class="btn btn-lg btn-primary">수정하기</button></div></div></div>';
      // 시프티 퇴근 확인창과 같은 h4 > h3 > b (innerHTML로 넣으면 브라우저가 h3를 h4 밖으로 빼서 글자 크기가 달라짐)
      var h3 = document.createElement('h3');
      h3.appendChild(document.createElement('b')).textContent = '근무일정도 수정하시겠습니까?';
      m.querySelector('.modal-title').appendChild(h3);
      m.addEventListener('click', function (e) {
        var btn = e.target.closest('.modal-footer .btn');
        if (!btn) return;
        m.remove();
        resolve(btn.classList.contains('btn-primary'));
      });
      var bar = document.getElementById('sft-widget-bar'); // 카드 바로 뒤: tick이 이 창을 먼저 잡도록
      document.body.insertBefore(m, bar ? bar.nextSibling : document.body.firstChild);
    });
  }
  async function requestShiftEdit(shift, hh, mm) {
    var back = location.href;
    editing = true;
    try {
      await waitFor(function () { return !document.querySelector('.modal.show'); }); // 퇴근 확인창이 닫힌 뒤
      todayCell().querySelector('.sft-shift.sft-event').click(); // 근무일정 팝오버
      var clickedAt = 0;
      var ins = await waitFor(function () { // 단일 수정 화면: 오늘 일정이 골라져 있고 끝 시간이 채워짐
        // 페이지를 연 뒤 처음 누른 [단일 근무일정 수정]은 시프티가 무시함 → 팝오버가 열려 있는 동안 1초마다 다시 누름
        var li = byText('sft-material-popover .sft-popover-container[style*="block"] li.dropdown-item', '단일 근무일정 수정');
        if (li && Date.now() - clickedAt > 1000) { clickedAt = Date.now(); li.click(); }
        var sel = document.querySelector('sft-send-edit-shifts-request-page sft-select[formcontrolname=shift_id] .dropdown-toggle');
        var s = sel && parseShift(sel.textContent);
        var i = document.querySelectorAll('sft-send-edit-shifts-request-page sft-time-picker-with-interval[formcontrolname=end_time] input');
        return s && s.start === shift.start && s.end === shift.end && i.length === 2 && i[0].value && i;
      });
      setTime(ins[0], hh);
      setTime(ins[1], mm);
      await sleep(500);
      var next = document.querySelector('.sft-page-header .btn-primary');
      if (next.disabled) return; // 10분 단위로 맞추니 원래 끝 시간과 같음 → 요청할 것 없음
      var end = ins[0].value + ':' + ins[1].value;
      if (!(await askEdit())) return; // [닫기] → 아무 것도 보내지 않음
      next.click();
      var send = await waitFor(function () {
        var b = document.querySelector('sft-review-request-modal.show .modal-footer .btn-primary');
        return b && !b.disabled && !b.classList.contains('disabled') && b;
      });
      var before = [].slice.call(document.querySelectorAll('#toast-container .toast'));
      send.click();
      var t = await waitFor(function () {
        return [].find.call(document.querySelectorAll('#toast-container .toast'), function (x) { return before.indexOf(x) < 0; });
      }, 15000);
      // 시프티 오류 문구는 그대로 카드에 나옴
      if (!/toast-(error|warning)/.test(t.className)) note = { text: '근무일정을 수정했습니다. (' + end + ')', cls: 'sft-w-ok', until: Date.now() + 8000 };
    } catch (e) {
      console.warn('[위젯] 근무일정 수정 요청 실패', e); // 어느 단계에서 멈췄는지 (디버그 포트로 볼 때)
      note = { text: '근무일정을 수정하지 못했습니다.', cls: 'sft-w-bad', until: Date.now() + 8000 };
    } finally {
      var pop = document.querySelector('sft-material-popover .sft-popover-container[style*="block"] .close'); // 팝오버에서 멈췄으면 닫음
      if (pop) pop.click();
      if (location.pathname !== new URL(back).pathname) { // 스케줄 화면으로 (달력이 있어야 다음 퇴근 판단이 됨)
        var close = document.querySelector('sft-review-request-modal.show .modal-footer .btn-tertiary');
        if (close) { close.click(); await sleep(500); }
        var x = document.querySelector('.sft-page-header button.close');
        if (x) x.click();
        try { await waitFor(function () { return location.pathname === new URL(back).pathname; }, 5000); } catch (e) { location.href = back; }
      }
      editing = false;
    }
  }

  function tick() {
    if (!document.head || !document.body) return;
    if (!document.getElementById('sft-widget-css')) {
      var s = document.createElement('style');
      s.id = 'sft-widget-css';
      s.textContent = css;
      document.head.appendChild(s);
      var f = document.createElement('link');
      f.rel = 'stylesheet';
      f.href = FONT_CSS;
      document.head.appendChild(f);
    }
    var bar = document.getElementById('sft-widget-bar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'sft-widget-bar';
      bar.innerHTML = '<span class="sft-w-time"></span><span class="sft-w-date"></span>';
      // 맨 앞에: 끌기 영역은 DOM 순서로 계산돼서, 토글보다 뒤에 있으면 스위치의 no-drag를 덮음 → 스위치를 누른 채 조금만 움직여도 토글 대신 창이 끌림
      document.body.insertBefore(bar, document.body.firstChild);
    }

    // 시계·날짜. 시프티 완료/오류 알림(toastr)이 떠 있으면 날짜 자리에 그 문구의 첫 줄
    // 예) "성공적으로 퇴근했습니다. (18:02)<br> 오늘도 수고하셨습니다!" → "퇴근했습니다. (18:02)" (카드 폭에 맞춤)
    var d = new Date();
    var time = pad(d.getHours()) + ':' + pad(d.getMinutes());
    var sub = d.getFullYear() + '년 ' + pad(d.getMonth() + 1) + '월 ' + pad(d.getDate()) + '일 (' + DAYS[d.getDay()] + ')';
    var toast = document.querySelector('#toast-container .toast'), cls = '';
    if (toast && /새로고침|refreshed/i.test(toast.textContent)) toast = null; // 마우스 올릴 때 하는 데이터 새로고침 알림은 카드에 안 띄움
    if (toast) {
      var tm = toast.querySelector('.toast-message');
      // 숨겨진 요소라 innerText는 빈 값 → <br> 전까지의 노드 글자를 직접 모음
      var first = '';
      for (var n = tm && tm.firstChild; n && n.nodeName !== 'BR'; n = n.nextSibling) first += n.textContent;
      first = first.trim().replace(/^성공적으로\s*/, '');
      if (first) sub = first;
      cls = /toast-(error|warning)/.test(toast.className) ? 'sft-w-bad' : 'sft-w-ok';
      var out = first.match(/퇴근했습니다\.?\s*\((\d{1,2}):(\d{2})\)/), late;
      if (out && !toast.__sftLateChecked && !editing) {
        toast.__sftLateChecked = true;
        late = lateShift(+out[1] * 60 + +out[2]);
        if (late) requestShiftEdit(late, pad(+out[1]), out[2]);
      }
    }
    if (note && Date.now() < note.until) { sub = note.text; cls = note.cls; }
    if (bar.firstChild.textContent !== time) bar.firstChild.textContent = time;
    if (bar.lastChild.textContent !== sub) bar.lastChild.textContent = sub;
    if (bar.className !== cls) bar.className = cls;

    // .show는 닫기 누르는 즉시 빠짐(사라지는 애니메이션 전) → 바로 카드로 돌아가 깜빡임 없음
    var modal = document.querySelector('.modal.show');
    // 출퇴근은 토글 하나로: 시프티가 스스로 띄우는 '근무일정 시작 알림'(토글과 같은 [출근하기])은 그 창의 [닫기]로 바로 닫음.
    // 기록은 안 되고, 시프티도 그 일정 알림을 다시 띄우지 않음. 닫히는 동안 창을 키우지 않게 없는 셈 침
    if (modal && modal.tagName === 'SFT-CLOCK-IN-POPUP-MODAL') {
      var popupClose = modal.querySelector('.modal-footer .btn-tertiary');
      if (popupClose) popupClose.click();
      modal = null;
    }
    var swalShown = document.body.classList.contains('swal2-shown') || document.documentElement.classList.contains('swal2-shown');
    var swal = swalShown ? document.querySelector('.swal2-container') : null;
    if (swal) {
      var sp = swal.querySelector('.swal2-popup'), sc = sp && sp.querySelector('.swal2-confirm');
      if (sp && autoConfirmSwal(sp)) swal = null; // 토글 한 번으로: 출근 확인은 위젯이 대신 누름
      else {
        enhanceNoShift(sp);
        breakSentences(sp && sp.querySelector('.swal2-html-container'));
        if (sp) sp.classList.toggle('sft-w-in', !!sc && sc.textContent.indexOf('출근') >= 0); // 출근 확인 버튼은 초록
      }
    }
    if (modal && autoConfirmModal(modal)) modal = null; // 토글 한 번으로: 확인창은 위젯이 대신 누름 (물어볼 장소가 있을 때만 보임)
    if (modal) {
      var pb = modal.querySelector('.modal-footer .btn-primary'); // 퇴근 버튼과 위젯의 [수정하기]는 진회색
      modal.classList.toggle('sft-w-out', !!pb && pb.textContent.indexOf('퇴근') >= 0 || modal.id === ASK_ID);
    }
    var box = modal ? modal.querySelector('.modal-content') : swal ? swal.querySelector('.swal2-popup') : null;
    // 토글이 없는 화면(로그인, 8초 지나도 안 뜨는 회사선택 등)이나 큰 양식 모달은 원래 화면. 로딩 중엔 카드 유지(새로고침 때 깜빡임 방지)
    var noToggle = !document.querySelector('sft-clock-in-out-button') &&
      (/\/accounts\//.test(location.pathname) || Date.now() - t0 > 8000);
    var big = modal && modal.querySelector('.modal-lg, .modal-xl');
    // 근무일정 수정 중엔 카드만 (위젯이 묻는 확인창이 떠 있을 때는 그 창도)
    var mode = editing && !document.getElementById(ASK_ID) ? 'compact' : noToggle || big ? 'full' : box ? 'popup' : 'compact';
    var html = document.documentElement;
    html.classList.toggle('sft-widget', mode !== 'full');
    html.classList.toggle('sft-popup', mode === 'popup');
    var msg = mode === 'popup' ? 'popup:' + (CARD_H + Math.ceil(box.getBoundingClientRect().height)) : mode;
    if (msg !== last && window.chrome && window.chrome.webview) {
      last = msg;
      window.chrome.webview.postMessage(msg);
    }
  }

  // 확인창이 열리고 닫히는 순간 바로 반응 (프레임당 한 번), 시계는 1초마다
  var queued = false;
  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () { queued = false; tick(); });
  }
  new MutationObserver(schedule).observe(document, // 문서 생성 직후라 <html>이 아직 없을 수 있어 document를 관찰
    { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'style'] });
  setInterval(tick, 1000);
})();
