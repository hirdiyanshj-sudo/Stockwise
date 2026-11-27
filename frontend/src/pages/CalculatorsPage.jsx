import React, { useEffect, useState } from "react";
import { Calculator, ChevronDown, ChevronUp } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api/client";
import { formatINR } from "../utils/formatters";

const TAX_FY_PRESETS = {
  "FY 2026-27": { stcg_rate_pct: 20, ltcg_rate_pct: 12.5, ltcg_exemption: 125000 },
  "FY 2025-26": { stcg_rate_pct: 20, ltcg_rate_pct: 12.5, ltcg_exemption: 125000 },
  "FY 2024-25 (Post-Jul 2024)": { stcg_rate_pct: 20, ltcg_rate_pct: 12.5, ltcg_exemption: 125000 },
  "FY 2023-24 (Legacy)": { stcg_rate_pct: 15, ltcg_rate_pct: 10, ltcg_exemption: 100000 },
};

export default function CalculatorsPage() {
  const [tab, setTab] = useState("sip");
  const [res, setRes] = useState(null);
  const [err, setErr] = useState("");
  const [showAdvancedBrok, setShowAdvancedBrok] = useState(true);

  const [sip, setSip] = useState({ monthly_investment: 10000, annual_return_pct: 12, years: 10 });
  const [lump, setLump] = useState({ principal: 100000, annual_return_pct: 12, years: 10 });
  const [cagr, setCagr] = useState({ initial_value: 100000, final_value: 250000, years: 5 });
  const [brok, setBrok] = useState({
    buy_price: 1000,
    sell_price: 1120,
    quantity: 50,
    segment: "delivery",
    exchange: "NSE",
    brokerage_flat: 20,
    brokerage_pct: 0,
    stt_rate_pct: 0.1,
    exchange_txn_rate_pct: 0.00297,
    sebi_rate_pct: 0.0001,
    stamp_duty_rate_pct: 0.015,
    gst_rate_pct: 18,
    dp_charges: 0,
    financial_year: "FY 2026-27",
  });
  const [tax, setTax] = useState({
    stcg_amount: 60000,
    ltcg_amount: 200000,
    financial_year: "FY 2026-27",
    stcg_rate_pct: 20,
    ltcg_rate_pct: 12.5,
    ltcg_exemption: 125000,
    surcharge_pct: 0,
    cess_pct: 4,
  });

  const handleBrokerageSegmentOrExChange = (next) => {
    const seg = next.segment;
    const ex = next.exchange;
    setBrok({
      ...next,
      stt_rate_pct: seg === "delivery" ? 0.1 : 0.025,
      stamp_duty_rate_pct: seg === "delivery" ? 0.015 : 0.003,
      exchange_txn_rate_pct: ex === "NSE" ? 0.00297 : 0.00375,
    });
  };

  const handleTaxFyChange = (fy) => {
    const preset = TAX_FY_PRESETS[fy] || TAX_FY_PRESETS["FY 2026-27"];
    setTax({
      ...tax,
      financial_year: fy,
      stcg_rate_pct: preset.stcg_rate_pct,
      ltcg_rate_pct: preset.ltcg_rate_pct,
      ltcg_exemption: preset.ltcg_exemption,
    });
  };

  const calculate = async (type = tab) => {
    setErr("");
    try {
      const body = type === "sip" ? sip : type === "lumpsum" ? lump : type === "cagr" ? cagr : type === "brokerage" ? brok : tax;
      const data = await api.post(`/calculators/${type}`, body);
      setRes(data);
    } catch (e) {
      setErr(e.message || "Invalid input values.");
    }
  };

  useEffect(() => {
    calculate(tab);
  }, [tab]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
          <Calculator className="h-5 w-5 text-emerald-500" />
          Indian Investment Calculators
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Interactive SIP, Lump Sum, CAGR, configurable NSE/BSE Brokerage & Statutory Charges, and FY-aware Capital Gains Tax estimators.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: "sip", label: "SIP Calculator" },
          { id: "lumpsum", label: "Lump Sum" },
          { id: "cagr", label: "CAGR" },
          { id: "brokerage", label: "Brokerage & Charges" },
          { id: "tax", label: "Capital Gains Tax" },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
              tab === t.id ? "bg-emerald-600 text-white border-emerald-600" : "bg-white dark:bg-navy-900 border-slate-200 dark:border-slate-800"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {err && <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-500">{err}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Input Form */}
        <div className="card-surface p-5 space-y-4 text-xs">
          {tab === "sip" && (
            <>
              <div><label className="block mb-1">Monthly SIP Amount (₹)</label><input type="number" className="input-field" value={sip.monthly_investment} onChange={(e) => setSip({ ...sip, monthly_investment: e.target.value })} /></div>
              <div><label className="block mb-1">Expected Annual Return (%)</label><input type="number" step="0.5" className="input-field" value={sip.annual_return_pct} onChange={(e) => setSip({ ...sip, annual_return_pct: e.target.value })} /></div>
              <div><label className="block mb-1">Duration (Years)</label><input type="number" className="input-field" value={sip.years} onChange={(e) => setSip({ ...sip, years: e.target.value })} /></div>
            </>
          )}
          {tab === "lumpsum" && (
            <>
              <div><label className="block mb-1">Initial Investment (₹)</label><input type="number" className="input-field" value={lump.principal} onChange={(e) => setLump({ ...lump, principal: e.target.value })} /></div>
              <div><label className="block mb-1">Expected Annual Return (%)</label><input type="number" step="0.5" className="input-field" value={lump.annual_return_pct} onChange={(e) => setLump({ ...lump, annual_return_pct: e.target.value })} /></div>
              <div><label className="block mb-1">Period (Years)</label><input type="number" className="input-field" value={lump.years} onChange={(e) => setLump({ ...lump, years: e.target.value })} /></div>
            </>
          )}
          {tab === "cagr" && (
            <>
              <div><label className="block mb-1">Initial Value (₹)</label><input type="number" className="input-field" value={cagr.initial_value} onChange={(e) => setCagr({ ...cagr, initial_value: e.target.value })} /></div>
              <div><label className="block mb-1">Final Value (₹)</label><input type="number" className="input-field" value={cagr.final_value} onChange={(e) => setCagr({ ...cagr, final_value: e.target.value })} /></div>
              <div><label className="block mb-1">Years</label><input type="number" step="0.5" className="input-field" value={cagr.years} onChange={(e) => setCagr({ ...cagr, years: e.target.value })} /></div>
            </>
          )}
          {tab === "brokerage" && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div><label className="block mb-1">Buy Price (₹)</label><input type="number" step="any" className="input-field" value={brok.buy_price} onChange={(e) => setBrok({ ...brok, buy_price: e.target.value })} /></div>
                <div><label className="block mb-1">Sell Price (₹)</label><input type="number" step="any" className="input-field" value={brok.sell_price} onChange={(e) => setBrok({ ...brok, sell_price: e.target.value })} /></div>
                <div><label className="block mb-1">Quantity</label><input type="number" className="input-field" value={brok.quantity} onChange={(e) => setBrok({ ...brok, quantity: e.target.value })} /></div>
                <div><label className="block mb-1">Flat Brokerage/Order (₹)</label><input type="number" step="any" className="input-field" value={brok.brokerage_flat} onChange={(e) => setBrok({ ...brok, brokerage_flat: e.target.value })} /></div>
                <div>
                  <label className="block mb-1">Segment</label>
                  <select className="input-field" value={brok.segment} onChange={(e) => handleBrokerageSegmentOrExChange({ ...brok, segment: e.target.value })}>
                    <option value="delivery">Equity Delivery</option>
                    <option value="intraday">Equity Intraday</option>
                  </select>
                </div>
                <div>
                  <label className="block mb-1">Exchange</label>
                  <select className="input-field" value={brok.exchange} onChange={(e) => handleBrokerageSegmentOrExChange({ ...brok, exchange: e.target.value })}>
                    <option value="NSE">NSE</option>
                    <option value="BSE">BSE</option>
                  </select>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowAdvancedBrok((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] text-emerald-500 font-semibold hover:underline"
              >
                {showAdvancedBrok ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                Configure Statutory Charge Rules (%)
              </button>

              {showAdvancedBrok && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 p-3 rounded-lg bg-slate-50 dark:bg-navy-850 border border-slate-200 dark:border-slate-800">
                  <div><label className="block text-[10px] text-slate-500 mb-1">STT Rate (%)</label><input type="number" step="0.001" className="input-field py-1 text-xs" value={brok.stt_rate_pct} onChange={(e) => setBrok({ ...brok, stt_rate_pct: e.target.value })} /></div>
                  <div><label className="block text-[10px] text-slate-500 mb-1">Exchange Txn (%)</label><input type="number" step="0.0001" className="input-field py-1 text-xs" value={brok.exchange_txn_rate_pct} onChange={(e) => setBrok({ ...brok, exchange_txn_rate_pct: e.target.value })} /></div>
                  <div><label className="block text-[10px] text-slate-500 mb-1">Stamp Duty (%)</label><input type="number" step="0.001" className="input-field py-1 text-xs" value={brok.stamp_duty_rate_pct} onChange={(e) => setBrok({ ...brok, stamp_duty_rate_pct: e.target.value })} /></div>
                  <div><label className="block text-[10px] text-slate-500 mb-1">SEBI Fee (%)</label><input type="number" step="0.0001" className="input-field py-1 text-xs" value={brok.sebi_rate_pct} onChange={(e) => setBrok({ ...brok, sebi_rate_pct: e.target.value })} /></div>
                  <div><label className="block text-[10px] text-slate-500 mb-1">GST (%)</label><input type="number" step="0.5" className="input-field py-1 text-xs" value={brok.gst_rate_pct} onChange={(e) => setBrok({ ...brok, gst_rate_pct: e.target.value })} /></div>
                  <div><label className="block text-[10px] text-slate-500 mb-1">DP Sell Charge (₹)</label><input type="number" step="any" className="input-field py-1 text-xs" value={brok.dp_charges} onChange={(e) => setBrok({ ...brok, dp_charges: e.target.value })} /></div>
                  <div className="col-span-2 sm:col-span-3"><label className="block text-[10px] text-slate-500 mb-1">Financial Year Reference</label><input type="text" className="input-field py-1 text-xs" value={brok.financial_year} onChange={(e) => setBrok({ ...brok, financial_year: e.target.value })} /></div>
                </div>
              )}
            </div>
          )}
          {tab === "tax" && (
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="block mb-1">Financial Year (Applies Default Indian Equity Tax Rules)</label>
                <select className="input-field" value={tax.financial_year} onChange={(e) => handleTaxFyChange(e.target.value)}>
                  {Object.keys(TAX_FY_PRESETS).map((fy) => (
                    <option key={fy} value={fy}>{fy}</option>
                  ))}
                </select>
              </div>
              <div><label className="block mb-1">STCG Gain (₹)</label><input type="number" className="input-field" value={tax.stcg_amount} onChange={(e) => setTax({ ...tax, stcg_amount: e.target.value })} /></div>
              <div><label className="block mb-1">LTCG Gain (₹)</label><input type="number" className="input-field" value={tax.ltcg_amount} onChange={(e) => setTax({ ...tax, ltcg_amount: e.target.value })} /></div>
              <div><label className="block mb-1">STCG Rate (%)</label><input type="number" step="0.5" className="input-field" value={tax.stcg_rate_pct} onChange={(e) => setTax({ ...tax, stcg_rate_pct: e.target.value })} /></div>
              <div><label className="block mb-1">LTCG Rate (%)</label><input type="number" step="0.5" className="input-field" value={tax.ltcg_rate_pct} onChange={(e) => setTax({ ...tax, ltcg_rate_pct: e.target.value })} /></div>
              <div><label className="block mb-1">LTCG Exemption (₹)</label><input type="number" className="input-field" value={tax.ltcg_exemption} onChange={(e) => setTax({ ...tax, ltcg_exemption: e.target.value })} /></div>
              <div><label className="block mb-1">Surcharge (%) / Cess (%)</label>
                <div className="grid grid-cols-2 gap-2">
                  <input type="number" step="0.5" className="input-field" value={tax.surcharge_pct} onChange={(e) => setTax({ ...tax, surcharge_pct: e.target.value })} title="Surcharge %" />
                  <input type="number" step="0.5" className="input-field" value={tax.cess_pct} onChange={(e) => setTax({ ...tax, cess_pct: e.target.value })} title="Cess %" />
                </div>
              </div>
            </div>
          )}
          <button onClick={() => calculate(tab)} className="btn-primary">Calculate</button>
        </div>

        {/* Results */}
        <div className="card-surface p-5 space-y-4">
          {res && (tab === "sip" || tab === "lumpsum") && (
            <>
              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-navy-850"><div className="text-slate-500">Invested</div><div className="text-sm font-bold font-mono">{formatINR(res.total_invested ?? res.initial_investment)}</div></div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-navy-850"><div className="text-slate-500">Est. Returns</div><div className="text-sm font-bold font-mono text-emerald-500">{formatINR(res.estimated_returns)}</div></div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-navy-850"><div className="text-slate-500">Maturity Value</div><div className="text-sm font-bold font-mono">{formatINR(res.maturity_value ?? res.future_value)}</div></div>
              </div>
              {res.yearly_breakdown && (
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={res.yearly_breakdown}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                      <XAxis dataKey="year" tick={{ fontSize: 11, fill: "#94a3b8" }} />
                      <YAxis tick={{ fontSize: 11, fill: "#94a3b8" }} />
                      <Tooltip formatter={(v) => formatINR(v)} contentStyle={{ backgroundColor: "#0f172a", borderColor: "#1e293b", fontSize: "12px" }} />
                      <Area type="monotone" dataKey="estimated_value" name="Total Value" stroke="#10b981" fill="rgba(16,185,129,0.2)" />
                      <Area type="monotone" dataKey="invested" name="Invested" stroke="#38bdf8" fill="rgba(56,189,248,0.12)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </>
          )}

          {res && tab === "cagr" && (
            <div className="grid grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-navy-850"><div className="text-slate-500">CAGR</div><div className="text-xl font-bold font-mono text-emerald-500">{res.cagr_pct}%</div></div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-navy-850"><div className="text-slate-500">Absolute Return</div><div className="text-xl font-bold font-mono">{res.absolute_return_pct}%</div></div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-navy-850"><div className="text-slate-500">Net Gain</div><div className="text-xl font-bold font-mono">{formatINR(res.net_gain)}</div></div>
            </div>
          )}

          {res && tab === "brokerage" && (
            <div className="space-y-2 text-xs font-mono">
              <div className="font-sans text-[11px] font-semibold text-emerald-500">
                {res.financial_year} • {res.exchange} Equity {res.segment?.toUpperCase()}
              </div>
              <div className="flex justify-between"><span>Turnover</span><span>{formatINR(res.turnover)}</span></div>
              <div className="flex justify-between"><span>Brokerage</span><span>{formatINR(res.brokerage)}</span></div>
              <div className="flex justify-between"><span>STT</span><span>{formatINR(res.stt)}</span></div>
              <div className="flex justify-between"><span>Exchange Txn Charges</span><span>{formatINR(res.exchange_transaction_charges)}</span></div>
              <div className="flex justify-between"><span>SEBI + IPFT Charges</span><span>{formatINR((res.sebi_charges || 0) + (res.ipft_charges || 0))}</span></div>
              <div className="flex justify-between"><span>Stamp Duty</span><span>{formatINR(res.stamp_duty)}</span></div>
              <div className="flex justify-between"><span>GST ({brok.gst_rate_pct}%)</span><span>{formatINR(res.gst)}</span></div>
              {res.dp_charges > 0 && <div className="flex justify-between"><span>DP Charges</span><span>{formatINR(res.dp_charges)}</span></div>}
              <div className="flex justify-between border-t pt-2 border-slate-200 dark:border-slate-800 font-bold"><span>Total Charges</span><span>{formatINR(res.total_charges)}</span></div>
              <div className={`flex justify-between text-sm font-bold ${res.net_pnl >= 0 ? "text-emerald-500" : "text-red-500"}`}><span>Estimated Net P&L</span><span>{formatINR(res.net_pnl)}</span></div>
              <ul className="font-sans list-disc pl-4 text-[11px] text-slate-500 pt-2 space-y-0.5">
                {(res.assumptions || []).map((a, i) => <li key={i}>{a}</li>)}
              </ul>
              <p className="font-sans text-[11px] text-amber-500 pt-1">{res.disclaimer}</p>
            </div>
          )}

          {res && tab === "tax" && (
            <div className="space-y-2 text-xs font-mono">
              <div className="font-sans text-[11px] font-semibold text-emerald-500">
                Applicable Year: {res.financial_year}
              </div>
              <div className="font-sans text-[11px] text-slate-400">{res.fy_rule_summary}</div>
              <div className="flex justify-between"><span>Taxable STCG ({res.stcg_rate_pct}%)</span><span>{formatINR(res.stcg_tax)}</span></div>
              <div className="flex justify-between"><span>LTCG Exemption Applied</span><span>{formatINR(res.ltcg_exemption_applied)}</span></div>
              <div className="flex justify-between"><span>Taxable LTCG ({res.ltcg_rate_pct}%)</span><span>{formatINR(res.ltcg_tax)}</span></div>
              {res.surcharge_amount > 0 && <div className="flex justify-between"><span>Surcharge ({res.surcharge_pct}%)</span><span>{formatINR(res.surcharge_amount)}</span></div>}
              <div className="flex justify-between"><span>Health & Education Cess ({res.cess_pct}%)</span><span>{formatINR(res.health_education_cess_4pct)}</span></div>
              <div className="flex justify-between border-t pt-2 border-slate-200 dark:border-slate-800 text-sm font-bold text-amber-500"><span>Total Estimated Tax</span><span>{formatINR(res.total_estimated_tax)}</span></div>
              <ul className="font-sans list-disc pl-4 text-[11px] text-slate-500 pt-2 space-y-0.5">
                {(res.assumptions || []).map((a, i) => <li key={i}>{a}</li>)}
              </ul>
              <p className="font-sans text-[11px] text-amber-500">{res.disclaimer}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
