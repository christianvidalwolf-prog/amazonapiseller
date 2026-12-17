import test from "node:test";
import assert from "node:assert/strict";
import {prepare} from "./replenishment.mjs";

const item = {
  sku:"TESTFBA", asin:"ASIN1", title:"Producto", provider:"Demo",
  sales_7:1, sales_30:2, sales_60:4, sales_365:6, stock_amz:0,
  sent_to_fba:1, reserved:2, supp_stock:10, days_left:3, final_rec:5,
  is_slow_moving:false, is_back_in_stock:false
};
const report = (...products)=>({summary:{last_update:"2025-01-01 07:00:00",total_skus:products.length},products});
test("Conserva la recomendación y elimina filas idénticas",()=>{
  assert.deepEqual(prepare(report(item,item),new Set()).products,[{...item,blocked:false,review:false}]);
});
test("No propone comprar SKU ambiguos, retirados o sin disponibilidad",()=>{
  const results = [
    ...prepare(report(item,{...item,asin:"ASIN2"}),new Set()).products,
    ...prepare(report(item),new Set(["TEST"])).products,
    ...prepare(report({...item,supp_stock:-2}),new Set()).products
  ];
  assert.equal(results.length,4);
  assert.ok(results.every(p=>p.final_rec===0));
});
test("Rechaza informes incompletos",()=>{
  assert.throws(()=>prepare(report({...item,sales_7:null}),new Set()));
  assert.throws(()=>prepare(report(),new Set()));
});
