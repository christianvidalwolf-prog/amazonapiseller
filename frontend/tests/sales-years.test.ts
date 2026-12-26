import assert from "node:assert/strict";
import test from "node:test";
import { formatSelectedMonthsLabel } from "../lib/salesFilter";
import { monthOptions, moveToYear, panelYears, yearLabels, yearMonths } from "../lib/salesYears";

const december = new Date("2026-12-31T23:00:00Z");
const january = new Date("2027-01-01T00:30:00Z");

test("the year list grows on January 1st", () => {
  assert.deepEqual(panelYears(december), [2026]);
  assert.deepEqual(panelYears(january), [2027, 2026]);
});

test("months of past years stay available", () => {
  const options = monthOptions(january);
  assert.equal(options.length, 13);
  assert.deepEqual(options.slice(0, 2), [{ value: "2027-01", label: "Enero 2027" }, { value: "2026-12", label: "Diciembre 2026" }]);
});

test("labels name both years, or neither when the period spans two", () => {
  assert.deepEqual(yearLabels("2027-01-01", "2027-01-20"), { current: "2027", previous: "2026", inPrevious: "en 2026" });
  assert.deepEqual(yearLabels("2026-12-20", "2027-01-18"), { current: "actual", previous: "año anterior", inPrevious: "el año anterior" });
});

test("chosen months move to another year and carry it in their label", () => {
  assert.deepEqual(moveToYear(["2027-01", "2027-02"], 2026), ["2026-01", "2026-02"]);
  assert.equal(formatSelectedMonthsLabel(yearMonths(2027)), "Todo el año 2027");
  assert.equal(formatSelectedMonthsLabel(["2027-02", "2027-01"]), "Ene, Feb 2027");
});
