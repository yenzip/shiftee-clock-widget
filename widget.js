// 시프티 페이지 안에서 실행. 호스트(Program.cs)에 창 모드를 알린다:
//   compact   : [시계·날짜 | 근무 토글] 카드 (완료 알림은 날짜 자리에 잠깐 표시)
//   popup:<h> : 카드 아래로 출퇴근 확인창·오류창을 이어 붙여 표시 (h = 전체 높이)
//   full      : 로그인·큰 양식 등은 원래 시프티 화면
(function () {
  if (window.__sftWidget) return;
  window.__sftWidget = true;

  // 출퇴근 장소 기억: 확인창에서 [출근하기]/[퇴근하기]를 누를 때 고른 장소를 저장하고, 다음부터 목록에 있으면 자동 선택.
  // 목록은 시프티가 현재 IP에서 허용된 장소만 보여주므로, 근무지가 바뀌어 목록에 없으면 다시 물어본다.
  var AREA_KEY = 'sftWidgetArea'; // Program.cs AreaKey와 같아야 함 (트레이 '출퇴근 장소 다시 고르기'가 지움)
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
    P + '#sft-widget-bar { border-bottom: 1px solid #eef0f3; }' +
    P + 'sft-clock-in-out-button { pointer-events: none !important; }' + // 확인창 떠 있는 동안 토글 중복 클릭 방지
    P + '#sft-widget-bar, ' + P + 'sft-clock-in-out-button { -webkit-app-region: no-drag; app-region: no-drag; }' +
    P + '.modal, ' + P + '.modal *, ' + P + '.swal2-container, ' + P + '.swal2-container * { visibility: visible !important; }' +
    P + '.modal { top: ' + CARD_H + 'px !important; height: calc(100% - ' + CARD_H + 'px) !important; padding: 0 !important; overflow: hidden !important; }' +
    // 시프티가 출퇴근 확인창에 min-width: 400px를 걸어 둠 → 카드 폭에 맞춤
    P + '.modal-dialog { margin: 0 !important; max-width: none !important; min-width: 0 !important; width: 100% !important; min-height: 0 !important;' +
    ' align-items: flex-start !important; transform: none !important; transition: none !important; }' +
    // 창 최대 높이를 넘으면(장소가 아주 많을 때) 제목·버튼은 두고 본문(장소 칩)만 스크롤
    P + '.modal-content { max-height: ' + (FULL_H - CARD_H) + 'px; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; background: #fff !important; font-family: ' + FONT + '; }' +
    P + '.modal-header { border-bottom: 0 !important; padding: 14px 18px 0 !important; }' +
    P + '.modal-header .close { display: none !important; }' +
    P + '.modal-title { font-size: 15px !important; font-weight: 600 !important; letter-spacing: -0.2px; color: #111827 !important; margin: 0 !important; }' +
    P + '.modal-title[data-sft-title] { font-size: 0 !important; }' +
    P + '.modal-title[data-sft-title]::after { content: attr(data-sft-title); font-size: 15px; }' +
    P + '.modal-body { padding: 10px 18px 0 !important; font-size: 13px; color: #374151; min-height: 0; overflow-y: auto; }' +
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
    // 장소 선택(기억한 장소가 없거나 목록에 없을 때만 보임): 카드 톤의 칩
    P + '.modal .sft-radio-container { display: flex !important; flex-wrap: wrap; gap: 6px; margin: 0 !important; }' +
    P + '.modal .sft-radio-label { display: inline-flex !important; align-items: center; margin: 0 !important; padding: 5px 10px; border: 1px solid #e5e7eb; border-radius: 8px; font-size: 13px; color: #374151; cursor: pointer; }' +
    P + '.modal .sft-radio-label:has(input:checked) { border-color: ' + GREEN + '; background: #f0fdf4; color: #15803d; font-weight: 600; }' +
    P + '.modal .sft-radio-label input { position: absolute !important; opacity: 0 !important; pointer-events: none; }' +
    P + '.modal .sft-radio-label span { margin: 0 !important; }' +
    P + '.modal .sft-clock-out-area, ' + P + '.modal .sft-description { font-size: 12px; color: #6b7280; }' +
    // 기억한 장소로 자동 선택됐으면 장소 관련 줄 전부 숨김
    P + '.sft-w-area-auto .modal-body { display: none !important; }' +
    P + '.sft-w-area-auto .modal-footer { padding-top: 16px !important; }' +
    // 오류창: 카드 바로 아래에 붙임 (전엔 높이가 창 전체라 가운데 정렬된 창이 아래로 밀려 버튼이 잘렸음)
    P + '.swal2-container { display: block !important; top: ' + CARD_H + 'px !important; bottom: 0 !important; height: auto !important; padding: 0 !important; background: transparent !important; }' +
    P + '.swal2-popup { width: 100% !important; margin: 0 !important; padding: 14px 18px 16px !important; border-radius: 0 !important; animation: none !important; font-family: ' + FONT + '; }' +
    P + '.swal2-modal::before { display: none !important; }' + // 시프티의 오류창 위 빨간 띠 → 대신 문구를 빨간 글씨로
    P + '.sft-error-alert .swal2-html-container { color: #dc2626 !important; }' +
    P + '.swal2-icon { display: none !important; }' +
    P + '.swal2-title { font-size: 15px !important; font-weight: 600 !important; text-align: left !important; color: #111827 !important; margin: 0 0 6px !important; padding: 0 !important; }' +
    P + '.swal2-html-container { font-size: 13px !important; text-align: left !important; color: #374151 !important; margin: 0 !important; padding: 0 !important; }' +
    P + '.swal2-actions { display: grid !important; grid-template-columns: 1fr; gap: 8px; width: 100%; margin: 14px 0 0 !important; }' +
    P + '.swal2-styled { margin: 0 !important; border-radius: 8px !important; font-size: 14px !important; font-weight: 600 !important; padding: 8px 0 !important; box-shadow: none !important; }' +
    // 오류·안내창의 [확인]은 닫기 버튼이라 진회색 (시프티 btn-danger의 빨간 테두리·최소 폭도 해제)
    P + '.swal2-confirm { background: ' + DARK + ' !important; border-color: ' + DARK + ' !important; min-width: 0 !important; width: 100% !important; }';

  var DAYS = '일월화수목금토', last = '', t0 = Date.now();
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function savedArea() { try { return localStorage.getItem(AREA_KEY); } catch (e) { return null; } }
  // 출퇴근 장소 창 (다른 시프티 창의 선택지는 건드리지 않음)
  var AREA_MODALS = ['SFT-CLOCK-OUT-MODAL', 'SFT-SELECT-AREA-MODAL-FOR-CLOCK-IN-OUT'];
  function isAreaModal(m) { return !!m && AREA_MODALS.indexOf(m.tagName) >= 0; }
  // 장소 정책: 1곳뿐이면 묻지 않음(기억은 그대로) / 여러 곳이면 기억한 장소가 목록에 있을 때 자동 선택
  //          / 그 밖(처음, 근무지 바뀜)은 그대로 둬서 한 번 고르게 함. 자동 선택되면 장소 줄을 숨김
  function autoArea(modal) {
    if (!isAreaModal(modal)) return;
    var labels = modal.querySelectorAll('.sft-radio-label'), saved = savedArea();
    var pick = labels.length === 1 ? labels[0]
      : saved && [].filter.call(labels, function (l) { return l.textContent.trim() === saved; })[0];
    if (!pick) return;
    var input = pick.querySelector('input[type=radio]');
    if (input && !input.checked) input.click(); // 시프티(Angular) 클릭 핸들러로 선택값 반영
    modal.classList.add('sft-w-area-auto');
    if (modal.tagName === 'SFT-SELECT-AREA-MODAL-FOR-CLOCK-IN-OUT') { // "장소 선택" 창은 장소를 숨기면 제목이 어색해서 확인 문구로
      var t = modal.querySelector('.modal-title'), b = modal.querySelector('.modal-footer .btn-primary');
      var title = t && b && '지금 ' + (b.textContent.indexOf('출근') >= 0 ? '출근' : '퇴근') + '하시겠습니까?';
      if (title && t.getAttribute('data-sft-title') !== title) t.setAttribute('data-sft-title', title); // 같은 값 재설정도 변경 감지를 깨워서 비교 후 설정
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
      document.body.appendChild(bar);
    }

    // 시계·날짜. 시프티 완료/오류 알림(toastr)이 떠 있으면 날짜 자리에 그 문구의 첫 줄
    // 예) "성공적으로 퇴근했습니다. (18:02)<br> 오늘도 수고하셨습니다!" → "퇴근했습니다. (18:02)" (카드 폭에 맞춤)
    var d = new Date();
    var time = pad(d.getHours()) + ':' + pad(d.getMinutes());
    var sub = d.getFullYear() + '년 ' + pad(d.getMonth() + 1) + '월 ' + pad(d.getDate()) + '일 (' + DAYS[d.getDay()] + ')';
    var toast = document.querySelector('#toast-container .toast'), cls = '';
    if (toast) {
      var tm = toast.querySelector('.toast-message');
      // 숨겨진 요소라 innerText는 빈 값 → <br> 전까지의 노드 글자를 직접 모음
      var first = '';
      for (var n = tm && tm.firstChild; n && n.nodeName !== 'BR'; n = n.nextSibling) first += n.textContent;
      first = first.trim().replace(/^성공적으로\s*/, '');
      if (first) sub = first;
      cls = /toast-(error|warning)/.test(toast.className) ? 'sft-w-bad' : 'sft-w-ok';
    }
    if (bar.firstChild.textContent !== time) bar.firstChild.textContent = time;
    if (bar.lastChild.textContent !== sub) bar.lastChild.textContent = sub;
    if (bar.className !== cls) bar.className = cls;

    // .show는 닫기 누르는 즉시 빠짐(사라지는 애니메이션 전) → 바로 카드로 돌아가 깜빡임 없음
    var modal = document.querySelector('.modal.show');
    var swalShown = document.body.classList.contains('swal2-shown') || document.documentElement.classList.contains('swal2-shown');
    var swal = swalShown ? document.querySelector('.swal2-container') : null;
    if (modal) {
      autoArea(modal);
      var pb = modal.querySelector('.modal-footer .btn-primary'); // 퇴근 버튼은 진회색
      modal.classList.toggle('sft-w-out', !!pb && pb.textContent.indexOf('퇴근') >= 0);
    }
    var box = modal ? modal.querySelector('.modal-content') : swal ? swal.querySelector('.swal2-popup') : null;
    // 토글이 없는 화면(로그인, 8초 지나도 안 뜨는 회사선택 등)이나 큰 양식 모달은 원래 화면. 로딩 중엔 카드 유지(새로고침 때 깜빡임 방지)
    var noToggle = !document.querySelector('sft-clock-in-out-button') &&
      (/\/accounts\//.test(location.pathname) || Date.now() - t0 > 8000);
    var big = modal && modal.querySelector('.modal-lg, .modal-xl');
    var mode = noToggle || big ? 'full' : box ? 'popup' : 'compact';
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
  // [출근하기]/[퇴근하기]를 누르는 순간 선택된 장소를 기억 ([닫기]면 기억 안 함)
  // 장소가 1곳뿐이던 경우는 기억을 건드리지 않음 → 현장(1곳)에 다녀와도 본사에서 고른 장소가 남음
  document.addEventListener('click', function (e) {
    var btn = e.target.closest && e.target.closest('.modal.show .modal-footer .btn-primary');
    var modal = btn && btn.closest('.modal');
    if (!isAreaModal(modal) || modal.querySelectorAll('.sft-radio-label').length < 2) return;
    var checked = modal.querySelector('.sft-radio-label input:checked');
    if (checked) try { localStorage.setItem(AREA_KEY, checked.closest('.sft-radio-label').textContent.trim()); } catch (err) { }
  }, true);

  new MutationObserver(schedule).observe(document, // 문서 생성 직후라 <html>이 아직 없을 수 있어 document를 관찰
    { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'style'] });
  setInterval(tick, 1000);
})();
