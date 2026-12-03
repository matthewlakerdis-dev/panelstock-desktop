const path=require('node:path');
module.exports={
  content:['cnc-panel-area-repair.js','cnc-recuts.js','cnc-part-rows.js','cnc-main-panel-groups.js','cnc-sheet-stock-edit.js','cnc-sticker-parser.js','cnc-sticker-review.js','cnc-order-qa-reset.js','cnc-order-id-reupload.js','index.html','qa-panel-area-import.js','qa-assembly-caps.js','reports-page.js','panelstock-client.js','order-dispatch-reversal.js','site-order-bulk-dispatch.js','active-orders-report.js'].map(file=>path.join(__dirname,file)),
  theme:{extend:{}},
  plugins:[]
};

