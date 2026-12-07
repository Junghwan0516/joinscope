"use strict";
importScripts("engine.js");
self.onmessage = ({ data }) => {
  const { id, type, left, right, options } = data;
  try {
    const l = JoinScope.parseCSV(left),
      r = JoinScope.parseCSV(right);
    const value =
      type === "profile"
        ? {
            leftHeaders: l.headers,
            rightHeaders: r.headers,
            leftRows: l.rows.length,
            rightRows: r.rows.length,
            leftPreview: l.rows.slice(0, 4),
            rightPreview: r.rows.slice(0, 4),
          }
        : JoinScope.audit(l, r, options);
    self.postMessage({ id, value });
  } catch (e) {
    self.postMessage({ id, error: e.message });
  }
};
