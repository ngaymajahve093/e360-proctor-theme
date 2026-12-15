// Chạy trong trang (world MAIN) để thay hàm RefreshData của trang Điểm danh/Nộp bài.
// Trang gốc: mỗi lần chọn Có mặt/Vắng... là xóa cả bảng (destroy) rồi tải lại -> màn hình nháy, ảnh/nhóm/nhận xét dựng lại.
// Ở đây: lấy dữ liệu mới ngầm, chỉ cập nhật những dòng có giá trị đổi; có gì bất thường thì dùng lại cách cũ của trang.
(function () {
  if (!/\/Proctor\/Checkin/i.test(location.pathname)) return;
  var tries = 0;
  (function hook() {
    var $ = window.jQuery;
    if (typeof window.RefreshData !== 'function' || !$ || !$.fn || !$.fn.dataTable) {
      if (++tries < 100) setTimeout(hook, 100);
      return;
    }
    if (window.RefreshData.e360x) return;
    var orig = window.RefreshData;
    var VOL = /image|avatar/i;   // link ảnh đổi mỗi lần tải (timestamp/checksum): không tính là thay đổi
    function sig(d) {
      var o = {};
      Object.keys(d || {}).sort().forEach(function (k) { if (!VOL.test(k)) o[k] = d[k]; });
      return JSON.stringify(o);
    }
    function soft() {
      var dt = $('#checkInTable').DataTable();
      var s = dt.settings()[0], aj = s && s.ajax;
      var params = dt.ajax.params && dt.ajax.params();
      if (!aj || !aj.url || !params) return orig();
      var token = $('input[name="__RequestVerificationToken"]', $('#__AjaxAntiForgeryForm')).val();
      var f1 = document.getElementById('CheckInOutFilter'), f2 = document.getElementById('CheckInStatus');
      var data = $.extend({}, params, {
        checkInOutFilter: f1 ? f1.value : '', checkInStatus: f2 ? f2.value : -1, __RequestVerificationToken: token
      });
      $.ajax({ type: 'POST', url: aj.url, data: data, dataType: 'json' }).done(function (json) {
        var list = json && json.data;
        if (!Array.isArray(list)) return orig();
        var rows = dt.rows(), cur = {};
        rows.every(function () { var d = this.data(); if (d) cur[d.ID] = this; });
        if (list.length !== rows.count() || list.some(function (d) { return !cur[d.ID]; })) return orig();
        try { if (typeof window.updateCheckInMeta === 'function') window.updateCheckInMeta(json); } catch (e) {}
        list.forEach(function (d) {
          var r = cur[d.ID], old = r.data();
          if (sig(old) === sig(d)) return;
          // giữ link ảnh cũ để không tải lại ảnh
          Object.keys(d).forEach(function (k) { if (VOL.test(k) && old[k] != null) d[k] = old[k]; });
          patchRow(dt, s, r, d);
        });
        $('.divProcessing').hide();
      }).fail(function () { orig(); });
    }
    // Chỉ thay nội dung những ô có kết quả hiển thị khác (ảnh, nút, nhận xét ở ô khác giữ nguyên -> không chớp)
    function patchRow(dt, s, r, d) {
      var idx = r.index(), ao = s.aoData[idx], tr = r.node();
      if (!ao || !tr) return r.data(d);
      var n = s.aoColumns.length, before = [], i;
      for (i = 0; i < n; i++) before.push(String(dt.cell(idx, i).render('display')));
      ao._aData = d; ao._aSortData = null; ao._aFilterData = null; ao._sFilterRow = null;
      for (i = 0; i < n; i++) {
        var h = String(dt.cell(idx, i).render('display'));
        if (h === before[i]) continue;
        var td = dt.cell(idx, i).node(); if (td) td.innerHTML = h;
      }
      try { if (typeof window.syncCheckInRowBackground === 'function') window.syncCheckInRowBackground(tr, d); } catch (e) {}
    }
    window.RefreshData = function () {
      try { soft(); } catch (e) { orig(); }
    };
    window.RefreshData.e360x = true;
    var btn = document.getElementById('btnCheckInOutFilter');
    if (btn) btn.onclick = function () { orig(); };   // đổi bộ lọc thì vẫn tải lại cả bảng như cũ
  })();
})();
