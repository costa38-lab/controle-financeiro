import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  Wallet, PiggyBank, TrendingUp, TrendingDown, Target, Plus, Trash2,
  ArrowUpCircle, ArrowDownCircle, X, LayoutDashboard, CreditCard, Flag,
  Repeat, Sparkles, Download, AlertTriangle, Send, Upload, FileText, Check, CircleAlert
} from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip, CartesianGrid } from "recharts";
import Papa from "papaparse";
import { storage } from "./lib/storage";

const C = {
  bg: "#0B0F14",
  surface: "#12181F",
  surfaceAlt: "#1A222C",
  border: "#232C36",
  borderSoft: "#1C2530",
  text: "#EDEFF2",
  textMuted: "#8B94A0",
  textFaint: "#5B6472",
  gold: "#C9A227",
  goldSoft: "#3A331C",
  teal: "#2DD4A7",
  tealSoft: "#153029",
  red: "#E5484D",
  redSoft: "#331A1B",
};

const ACCOUNT_COLORS = ["#2DD4A7", "#C9A227", "#5B8DEF", "#E5788A", "#8B7CE8"];
const CATEGORIES = ["Mercado", "Moradia", "Transporte", "Lazer", "Saúde", "Educação", "Assinaturas", "Outros"];
const CURRENCIES = ["BRL", "USD", "EUR", "GBP"];

const fmt = (v, cur = "BRL") =>
  (v ?? 0).toLocaleString("pt-BR", { style: "currency", currency: cur });

const uid = () => Math.random().toString(36).slice(2, 10);
const STORAGE_KEY = "nexus-finance-state-v2";

const SEED = {
  accounts: [
    { id: uid(), name: "Conta corrente", type: "Banco", balance: 4230.5, color: ACCOUNT_COLORS[0], currency: "BRL", rate: 1 },
    { id: uid(), name: "Carteira", type: "Dinheiro", balance: 180, color: ACCOUNT_COLORS[1], currency: "BRL", rate: 1 },
  ],
  transactions: [],
  goals: [
    { id: uid(), name: "Reserva de emergência", target: 15000, current: 6200, deadline: "2027-01-31" },
  ],
  budgets: [
    { id: uid(), category: "Mercado", limit: 900 },
    { id: uid(), category: "Lazer", limit: 400 },
  ],
  subscriptions: [],
};

function daysBetween(a, b) {
  return Math.max(1, Math.ceil((b - a) / 86400000));
}
function advanceDate(dateStr, freq) {
  const d = new Date(dateStr);
  if (freq === "weekly") d.setDate(d.getDate() + 7);
  else if (freq === "yearly") d.setFullYear(d.getFullYear() + 1);
  else d.setMonth(d.getMonth() + 1);
  return d.toISOString().slice(0, 10);
}

function processSubscriptions(state) {
  let { accounts, transactions, subscriptions } = state;
  accounts = [...accounts];
  transactions = [...transactions];
  const today = new Date().toISOString().slice(0, 10);
  const updatedSubs = subscriptions.map((s) => {
    let next = s.nextDate;
    let guard = 0;
    while (next <= today && guard < 24) {
      const accIdx = accounts.findIndex((a) => a.id === s.accountId);
      if (accIdx >= 0) accounts[accIdx] = { ...accounts[accIdx], balance: accounts[accIdx].balance - s.amount };
      transactions.unshift({
        id: uid(), kind: "expense", description: s.name, amount: s.amount,
        category: s.category, accountId: s.accountId, date: next, fromSubscription: s.id,
      });
      next = advanceDate(next, s.frequency);
      guard++;
    }
    return { ...s, nextDate: next };
  });
  return { ...state, accounts, transactions, subscriptions: updatedSubs };
}

export default function NexusFinance() {
  const [state, setState] = useState(null);
  const [tab, setTab] = useState("dashboard");
  const [txModal, setTxModal] = useState(false);
  const [acctModal, setAcctModal] = useState(false);
  const [goalModal, setGoalModal] = useState(false);
  const [budgetModal, setBudgetModal] = useState(false);
  const [subModal, setSubModal] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      let loaded = SEED;
      try {
        const res = await storage.get(STORAGE_KEY);
        if (res) loaded = JSON.parse(res.value);
      } catch {}
      if (!loaded.budgets) loaded.budgets = [];
      if (!loaded.subscriptions) loaded.subscriptions = [];
      loaded.accounts = loaded.accounts.map((a) => ({ currency: "BRL", rate: 1, ...a }));
      setState(processSubscriptions(loaded));
    })();
  }, []);

  useEffect(() => {
    if (!state) return;
    setSaving(true);
    const t = setTimeout(async () => {
      try {
        await storage.set(STORAGE_KEY, JSON.stringify(state));
      } catch {}
      setSaving(false);
    }, 300);
    return () => clearTimeout(t);
  }, [state]);

  const stats = useMemo(() => {
    if (!state) return null;
    const totalBalance = state.accounts.reduce((s, a) => s + a.balance * (a.rate || 1), 0);
    const now = new Date();
    const monthKey = `${now.getFullYear()}-${now.getMonth()}`;
    let income = 0, expense = 0;
    const byCategory = {};
    state.transactions.forEach((t) => {
      const d = new Date(t.date);
      const k = `${d.getFullYear()}-${d.getMonth()}`;
      if (k !== monthKey) return;
      if (t.kind === "income") income += t.amount;
      else {
        expense += t.amount;
        byCategory[t.category] = (byCategory[t.category] || 0) + t.amount;
      }
    });
    const chartData = Object.entries(byCategory)
      .map(([name, value]) => ({ name, value: Math.round(value) }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
    return { totalBalance, income, expense, net: income - expense, chartData, byCategory };
  }, [state]);

  if (!state || !stats) {
    return (
      <div style={{ background: C.bg, minHeight: 400, display: "flex", alignItems: "center", justifyContent: "center", color: C.textMuted, fontSize: 14 }}>
        Carregando…
      </div>
    );
  }

  function addTransaction(tx) {
    setState((s) => {
      const accounts = s.accounts.map((a) =>
        a.id === tx.accountId
          ? { ...a, balance: a.balance + (tx.kind === "income" ? tx.amount : -tx.amount) }
          : a
      );
      return { ...s, accounts, transactions: [{ ...tx, id: uid() }, ...s.transactions] };
    });
  }
  function addAccount(acc) { setState((s) => ({ ...s, accounts: [...s.accounts, { ...acc, id: uid() }] })); }
  function deleteAccount(id) { setState((s) => ({ ...s, accounts: s.accounts.filter((a) => a.id !== id) })); }
  function addGoal(g) { setState((s) => ({ ...s, goals: [...s.goals, { ...g, id: uid() }] })); }
  function deleteGoal(id) { setState((s) => ({ ...s, goals: s.goals.filter((g) => g.id !== id) })); }
  function contributeToGoal(id, amount) {
    setState((s) => ({ ...s, goals: s.goals.map((g) => (g.id === id ? { ...g, current: g.current + amount } : g)) }));
  }
  function addBudget(b) { setState((s) => ({ ...s, budgets: [...s.budgets.filter((x) => x.category !== b.category), { ...b, id: uid() }] })); }
  function deleteBudget(id) { setState((s) => ({ ...s, budgets: s.budgets.filter((b) => b.id !== id) })); }
  function addSubscription(sub) { setState((s) => processSubscriptions({ ...s, subscriptions: [...s.subscriptions, { ...sub, id: uid() }] })); }
  function deleteSubscription(id) { setState((s) => ({ ...s, subscriptions: s.subscriptions.filter((x) => x.id !== id) })); }

  function importTransactions(rows, accountId) {
    setState((s) => {
      const netDelta = rows.reduce((sum, r) => sum + r.amount, 0);
      const accounts = s.accounts.map((a) => (a.id === accountId ? { ...a, balance: a.balance + netDelta } : a));
      const newTx = rows.map((r) => ({
        id: uid(),
        kind: r.amount >= 0 ? "income" : "expense",
        description: r.description,
        amount: Math.abs(r.amount),
        category: r.category || "Outros",
        accountId,
        date: r.date,
        imported: true,
      }));
      return { ...s, accounts, transactions: [...newTx, ...s.transactions] };
    });
  }

  function exportCSV() {
    const rows = [["Data", "Descrição", "Tipo", "Categoria", "Conta", "Valor"]];
    state.transactions.forEach((t) => {
      const accName = state.accounts.find((a) => a.id === t.accountId)?.name || "";
      rows.push([t.date, t.description, t.kind === "income" ? "Receita" : "Despesa", t.category || "", accName, t.amount]);
    });
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "transacoes-nexus-finance.csv";
    a.click(); URL.revokeObjectURL(url);
  }

  const TABS = [
    { id: "dashboard", label: "Painel", icon: LayoutDashboard },
    { id: "accounts", label: "Contas", icon: CreditCard },
    { id: "transactions", label: "Transações", icon: Wallet },
    { id: "budgets", label: "Orçamento", icon: AlertTriangle },
    { id: "subscriptions", label: "Assinaturas", icon: Repeat },
    { id: "goals", label: "Metas", icon: Flag },
    { id: "import", label: "Importar", icon: Upload },
    { id: "ai", label: "IA financeira", icon: Sparkles },
  ];

  return (
    <div style={{ background: C.bg, color: C.text, minHeight: 500, fontFamily: "inherit" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "20px 24px 16px", borderBottom: `1px solid ${C.borderSoft}` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ width: 30, height: 30, borderRadius: 8, background: C.goldSoft, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <PiggyBank size={16} color={C.gold} />
          </div>
          <span style={{ fontSize: 16, fontWeight: 500, letterSpacing: "-0.01em" }}>Nexus Finance</span>
        </div>
        <span style={{ fontSize: 11, color: C.textFaint }}>{saving ? "salvando…" : "sincronizado"}</span>
      </div>

      <div style={{ display: "flex", gap: 4, padding: "12px 24px 0", flexWrap: "wrap" }}>
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              style={{
                display: "flex", alignItems: "center", gap: 6,
                padding: "8px 14px", borderRadius: 8, border: "none",
                background: active ? C.surfaceAlt : "transparent",
                color: active ? C.text : C.textMuted,
                fontSize: 13, fontWeight: active ? 500 : 400, cursor: "pointer",
              }}
            >
              <Icon size={14} /> {t.label}
            </button>
          );
        })}
      </div>

      <div style={{ padding: 24 }}>
        {tab === "dashboard" && (
          <Dashboard stats={stats} goals={state.goals} budgets={state.budgets} onNewTx={() => setTxModal(true)} />
        )}
        {tab === "accounts" && (
          <Accounts accounts={state.accounts} onAdd={() => setAcctModal(true)} onDelete={deleteAccount} />
        )}
        {tab === "transactions" && (
          <Transactions transactions={state.transactions} accounts={state.accounts} onAdd={() => setTxModal(true)} onExport={exportCSV} />
        )}
        {tab === "budgets" && (
          <Budgets budgets={state.budgets} byCategory={stats.byCategory} onAdd={() => setBudgetModal(true)} onDelete={deleteBudget} />
        )}
        {tab === "subscriptions" && (
          <Subscriptions subs={state.subscriptions} accounts={state.accounts} onAdd={() => setSubModal(true)} onDelete={deleteSubscription} />
        )}
        {tab === "goals" && (
          <Goals goals={state.goals} onAdd={() => setGoalModal(true)} onDelete={deleteGoal} onContribute={contributeToGoal} />
        )}
        {tab === "import" && (
          <ImportPanel accounts={state.accounts} existingTransactions={state.transactions} onImport={importTransactions} />
        )}
        {tab === "ai" && <AIAssistant state={state} stats={stats} />}
      </div>

      {txModal && <TxModal accounts={state.accounts} onClose={() => setTxModal(false)} onSubmit={(tx) => { addTransaction(tx); setTxModal(false); }} />}
      {acctModal && <AcctModal onClose={() => setAcctModal(false)} onSubmit={(a) => { addAccount(a); setAcctModal(false); }} />}
      {goalModal && <GoalModal onClose={() => setGoalModal(false)} onSubmit={(g) => { addGoal(g); setGoalModal(false); }} />}
      {budgetModal && <BudgetModal onClose={() => setBudgetModal(false)} onSubmit={(b) => { addBudget(b); setBudgetModal(false); }} />}
      {subModal && <SubModal accounts={state.accounts} onClose={() => setSubModal(false)} onSubmit={(s) => { addSubscription(s); setSubModal(false); }} />}
    </div>
  );
}

function Card({ children, style }) {
  return <div style={{ background: C.surface, border: `1px solid ${C.borderSoft}`, borderRadius: 12, padding: 18, ...style }}>{children}</div>;
}

function Dashboard({ stats, goals, budgets, onNewTx }) {
  const overBudget = budgets.filter((b) => (stats.byCategory[b.category] || 0) > b.limit);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12 }}>
        <StatCard label="Patrimônio" value={fmt(stats.totalBalance)} icon={Wallet} color={C.gold} bg={C.goldSoft} />
        <StatCard label="Receitas do mês" value={fmt(stats.income)} icon={ArrowUpCircle} color={C.teal} bg={C.tealSoft} />
        <StatCard label="Despesas do mês" value={fmt(stats.expense)} icon={ArrowDownCircle} color={C.red} bg={C.redSoft} />
        <StatCard label="Saldo do mês" value={fmt(stats.net)} icon={stats.net >= 0 ? TrendingUp : TrendingDown}
          color={stats.net >= 0 ? C.teal : C.red} bg={stats.net >= 0 ? C.tealSoft : C.redSoft} />
      </div>

      {overBudget.length > 0 && (
        <Card style={{ borderColor: C.red, background: C.redSoft }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: C.red }}>
            <AlertTriangle size={14} />
            {overBudget.map((b) => b.category).join(", ")} {overBudget.length > 1 ? "estão acima" : "está acima"} do orçamento este mês.
          </div>
        </Card>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: 12 }}>
        <Card>
          <div style={{ fontSize: 13, fontWeight: 500, marginBottom: 14 }}>Gastos por categoria — este mês</div>
          {stats.chartData.length === 0 ? (
            <EmptyState text="Nenhuma despesa registrada este mês ainda." action="Adicionar transação" onAction={onNewTx} />
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={stats.chartData} margin={{ left: -20 }}>
                <CartesianGrid stroke={C.borderSoft} vertical={false} />
                <XAxis dataKey="name" stroke={C.textFaint} fontSize={11} tickLine={false} axisLine={{ stroke: C.borderSoft }} />
                <YAxis stroke={C.textFaint} fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={{ background: C.surfaceAlt, border: `1px solid ${C.border}`, borderRadius: 8, fontSize: 12 }} labelStyle={{ color: C.text }} formatter={(v) => fmt(v)} />
                <Bar dataKey="value" fill={C.gold} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </Card>

        <Card>
          <div style={{ fontSize: 13, fontWeight: 500, marginBottom: 14 }}>Metas em andamento</div>
          {goals.length === 0 ? (
            <div style={{ fontSize: 12, color: C.textMuted }}>Nenhuma meta criada.</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {goals.slice(0, 3).map((g) => {
                const pct = Math.min(100, Math.round((g.current / g.target) * 100));
                return (
                  <div key={g.id}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 6 }}>
                      <span>{g.name}</span><span style={{ color: C.textMuted }}>{pct}%</span>
                    </div>
                    <div style={{ height: 6, background: C.surfaceAlt, borderRadius: 3, overflow: "hidden" }}>
                      <div style={{ height: "100%", width: `${pct}%`, background: C.gold, borderRadius: 3 }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

function StatCard({ label, value, icon: Icon, color, bg }) {
  return (
    <Card style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ width: 28, height: 28, borderRadius: 7, background: bg, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Icon size={14} color={color} />
      </div>
      <div>
        <div style={{ fontSize: 11, color: C.textMuted }}>{label}</div>
        <div style={{ fontSize: 18, fontWeight: 500, marginTop: 2 }}>{value}</div>
      </div>
    </Card>
  );
}

function EmptyState({ text, action, onAction }) {
  return (
    <div style={{ textAlign: "center", padding: "30px 10px", color: C.textMuted, fontSize: 12 }}>
      <div style={{ marginBottom: 10 }}>{text}</div>
      {action && <button onClick={onAction} style={btnGhost()}>{action}</button>}
    </div>
  );
}

function Accounts({ accounts, onAdd, onDelete }) {
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
        <div style={{ fontSize: 14, fontWeight: 500 }}>Contas</div>
        <button onClick={onAdd} style={btnPrimary()}><Plus size={13} /> Nova conta</button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
        {accounts.map((a) => (
          <Card key={a.id} style={{ position: "relative" }}>
            <button onClick={() => onDelete(a.id)} style={iconBtn()} aria-label="Excluir conta"><Trash2 size={13} /></button>
            <div style={{ width: 8, height: 8, borderRadius: 4, background: a.color, marginBottom: 10 }} />
            <div style={{ fontSize: 13, fontWeight: 500 }}>{a.name}</div>
            <div style={{ fontSize: 11, color: C.textMuted, marginBottom: 10 }}>{a.type} · {a.currency}</div>
            <div style={{ fontSize: 18, fontWeight: 500 }}>{fmt(a.balance, a.currency)}</div>
            {a.currency !== "BRL" && (
              <div style={{ fontSize: 11, color: C.textFaint, marginTop: 2 }}>≈ {fmt(a.balance * (a.rate || 1))}</div>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}

function Transactions({ transactions, accounts, onAdd, onExport }) {
  const accName = (id) => accounts.find((a) => a.id === id)?.name || "—";
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
        <div style={{ fontSize: 14, fontWeight: 500 }}>Transações</div>
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={onExport} style={btnGhost2()}><Download size={13} /> Exportar CSV</button>
          <button onClick={onAdd} style={btnPrimary()}><Plus size={13} /> Nova transação</button>
        </div>
      </div>
      <Card style={{ padding: 0 }}>
        {transactions.length === 0 ? (
          <EmptyState text="Nenhuma transação ainda." action="Adicionar a primeira" onAction={onAdd} />
        ) : (
          transactions.map((t, i) => (
            <div key={t.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 16px", borderBottom: i < transactions.length - 1 ? `1px solid ${C.borderSoft}` : "none" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{ width: 26, height: 26, borderRadius: 7, background: t.kind === "income" ? C.tealSoft : C.redSoft, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  {t.kind === "income" ? <ArrowUpCircle size={13} color={C.teal} /> : <ArrowDownCircle size={13} color={C.red} />}
                </div>
                <div>
                  <div style={{ fontSize: 13, display: "flex", alignItems: "center", gap: 6 }}>
                    {t.description} {t.fromSubscription && <Repeat size={11} color={C.textFaint} />}
                  </div>
                  <div style={{ fontSize: 11, color: C.textMuted }}>
                    {accName(t.accountId)} · {t.kind === "expense" ? t.category : "Receita"} · {new Date(t.date).toLocaleDateString("pt-BR")}
                  </div>
                </div>
              </div>
              <div style={{ fontSize: 13, fontWeight: 500, color: t.kind === "income" ? C.teal : C.text }}>
                {t.kind === "income" ? "+" : "-"}{fmt(t.amount)}
              </div>
            </div>
          ))
        )}
      </Card>
    </div>
  );
}

function Budgets({ budgets, byCategory, onAdd, onDelete }) {
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
        <div style={{ fontSize: 14, fontWeight: 500 }}>Orçamento mensal</div>
        <button onClick={onAdd} style={btnPrimary()}><Plus size={13} /> Novo limite</button>
      </div>
      {budgets.length === 0 ? (
        <Card><EmptyState text="Nenhum orçamento definido. Crie limites para acompanhar gastos por categoria." action="Criar orçamento" onAction={onAdd} /></Card>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 12 }}>
          {budgets.map((b) => {
            const spent = byCategory[b.category] || 0;
            const pct = Math.min(100, Math.round((spent / b.limit) * 100));
            const over = spent > b.limit;
            return (
              <Card key={b.id} style={{ position: "relative", borderColor: over ? C.red : C.borderSoft }}>
                <button onClick={() => onDelete(b.id)} style={iconBtn()} aria-label="Excluir orçamento"><Trash2 size={13} /></button>
                <div style={{ fontSize: 13, fontWeight: 500, marginBottom: 6 }}>{b.category}</div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 6 }}>
                  <span style={{ color: over ? C.red : C.text }}>{fmt(spent)}</span>
                  <span style={{ color: C.textMuted }}>de {fmt(b.limit)}</span>
                </div>
                <div style={{ height: 6, background: C.surfaceAlt, borderRadius: 3, overflow: "hidden" }}>
                  <div style={{ height: "100%", width: `${pct}%`, background: over ? C.red : C.gold, borderRadius: 3 }} />
                </div>
                {over && <div style={{ fontSize: 11, color: C.red, marginTop: 8 }}>Excedido em {fmt(spent - b.limit)}</div>}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Subscriptions({ subs, accounts, onAdd, onDelete }) {
  const accName = (id) => accounts.find((a) => a.id === id)?.name || "—";
  const monthlyTotal = subs.reduce((sum, s) => sum + (s.frequency === "weekly" ? s.amount * 4.33 : s.frequency === "yearly" ? s.amount / 12 : s.amount), 0);
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
        <div style={{ fontSize: 14, fontWeight: 500 }}>Assinaturas e recorrências</div>
        <button onClick={onAdd} style={btnPrimary()}><Plus size={13} /> Nova recorrência</button>
      </div>
      {subs.length > 0 && (
        <Card style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 11, color: C.textMuted }}>Compromisso mensal estimado</div>
          <div style={{ fontSize: 18, fontWeight: 500 }}>{fmt(monthlyTotal)}</div>
        </Card>
      )}
      <Card style={{ padding: 0 }}>
        {subs.length === 0 ? (
          <EmptyState text="Nenhuma assinatura cadastrada." action="Adicionar recorrência" onAction={onAdd} />
        ) : (
          subs.map((s, i) => (
            <div key={s.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 16px", borderBottom: i < subs.length - 1 ? `1px solid ${C.borderSoft}` : "none" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{ width: 26, height: 26, borderRadius: 7, background: C.goldSoft, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <Repeat size={13} color={C.gold} />
                </div>
                <div>
                  <div style={{ fontSize: 13 }}>{s.name}</div>
                  <div style={{ fontSize: 11, color: C.textMuted }}>
                    {accName(s.accountId)} · {s.frequency === "monthly" ? "Mensal" : s.frequency === "weekly" ? "Semanal" : "Anual"} · próxima em {new Date(s.nextDate).toLocaleDateString("pt-BR")}
                  </div>
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{ fontSize: 13, fontWeight: 500 }}>{fmt(s.amount)}</div>
                <button onClick={() => onDelete(s.id)} style={{ background: "transparent", border: "none", color: C.textFaint, cursor: "pointer" }} aria-label="Excluir"><Trash2 size={13} /></button>
              </div>
            </div>
          ))
        )}
      </Card>
    </div>
  );
}

function parseOFX(text) {
  const rows = [];
  const blocks = text.split(/<STMTTRN>/i).slice(1);
  blocks.forEach((block) => {
    const get = (tag) => {
      const m = block.match(new RegExp(`<${tag}>([^<\r\n]+)`, "i"));
      return m ? m[1].trim() : "";
    };
    const dateRaw = get("DTPOSTED");
    const amtRaw = get("TRNAMT");
    if (!dateRaw || !amtRaw) return;
    const date = `${dateRaw.slice(0, 4)}-${dateRaw.slice(4, 6)}-${dateRaw.slice(6, 8)}`;
    const description = get("NAME") || get("MEMO") || "Transação importada";
    rows.push({ date, description, amount: parseFloat(amtRaw) });
  });
  return rows;
}

function guessColumn(headers, keywords) {
  const idx = headers.findIndex((h) => keywords.some((k) => h.toLowerCase().includes(k)));
  return idx >= 0 ? headers[idx] : headers[0];
}

function ImportPanel({ accounts, existingTransactions, onImport }) {
  const [stage, setStage] = useState("upload");
  const [fileName, setFileName] = useState("");
  const [csvHeaders, setCsvHeaders] = useState([]);
  const [csvRows, setCsvRows] = useState([]);
  const [mapping, setMapping] = useState({ date: "", description: "", amount: "" });
  const [preview, setPreview] = useState([]);
  const [accountId, setAccountId] = useState(accounts[0]?.id || "");
  const [error, setError] = useState("");

  function handleFile(e) {
    const file = e.target.files[0];
    if (!file) return;
    setFileName(file.name);
    setError("");
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target.result;
      const ext = file.name.split(".").pop().toLowerCase();
      if (ext === "ofx" || ext === "qfx") {
        const rows = parseOFX(text);
        if (rows.length === 0) { setError("Não foi possível encontrar transações neste arquivo OFX."); return; }
        setPreview(markDuplicates(rows));
        setStage("preview");
      } else {
        const parsed = Papa.parse(text, { header: true, skipEmptyLines: true });
        const headers = parsed.meta.fields || [];
        if (headers.length === 0) { setError("Não foi possível ler as colunas do CSV."); return; }
        setCsvHeaders(headers);
        setCsvRows(parsed.data);
        setMapping({
          date: guessColumn(headers, ["data", "date"]),
          description: guessColumn(headers, ["descri", "hist", "memo", "desc"]),
          amount: guessColumn(headers, ["valor", "amount", "montante"]),
        });
        setStage("map");
      }
    };
    reader.readAsText(file, "ISO-8859-1");
  }

  function markDuplicates(rows) {
    return rows.map((r) => {
      const dup = existingTransactions.some((t) => t.date === r.date && Math.abs(t.amount - Math.abs(r.amount)) < 0.01);
      return { ...r, category: "Outros", include: !dup, duplicate: dup };
    });
  }

  function confirmMapping() {
    const rows = csvRows
      .map((row) => {
        const rawAmount = (row[mapping.amount] || "0").toString().replace(/\./g, "").replace(",", ".").replace(/[^\d.-]/g, "");
        const amount = parseFloat(rawAmount);
        return { date: normalizeDate(row[mapping.date]), description: row[mapping.description] || "Transação importada", amount };
      })
      .filter((r) => r.date && !isNaN(r.amount));
    setPreview(markDuplicates(rows));
    setStage("preview");
  }

  function normalizeDate(raw) {
    if (!raw) return "";
    raw = raw.trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
    const m = raw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
    if (m) {
      let [, d, mo, y] = m;
      if (y.length === 2) y = "20" + y;
      return `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
    }
    return "";
  }

  function toggleRow(i) {
    setPreview((p) => p.map((r, idx) => (idx === i ? { ...r, include: !r.include } : r)));
  }
  function setRowCategory(i, cat) {
    setPreview((p) => p.map((r, idx) => (idx === i ? { ...r, category: cat } : r)));
  }

  function finishImport() {
    const rows = preview.filter((r) => r.include).map((r) => ({ date: r.date, description: r.description, amount: r.amount, category: r.category }));
    onImport(rows, accountId);
    setStage("done");
  }

  function reset() {
    setStage("upload"); setFileName(""); setCsvHeaders([]); setCsvRows([]); setPreview([]); setError("");
  }

  const includedCount = preview.filter((r) => r.include).length;

  return (
    <div>
      <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 14 }}>Importar extrato</div>

      {stage === "upload" && (
        <Card>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "30px 10px", gap: 10 }}>
            <div style={{ width: 40, height: 40, borderRadius: 10, background: C.goldSoft, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Upload size={18} color={C.gold} />
            </div>
            <div style={{ fontSize: 13, color: C.textMuted, textAlign: "center" }}>
              Envie um extrato em CSV ou OFX/QFX do seu banco.<br />O sistema tenta reconhecer as colunas automaticamente.
            </div>
            <label style={{ ...btnPrimary(), cursor: "pointer", marginTop: 6 }}>
              <FileText size={13} /> Escolher arquivo
              <input type="file" accept=".csv,.ofx,.qfx" onChange={handleFile} style={{ display: "none" }} />
            </label>
            {error && <div style={{ fontSize: 12, color: C.red, marginTop: 4 }}>{error}</div>}
          </div>
        </Card>
      )}

      {stage === "map" && (
        <Card>
          <div style={{ fontSize: 12, color: C.textMuted, marginBottom: 12 }}>Arquivo: {fileName} · confirme quais colunas correspondem a cada campo</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, marginBottom: 16 }}>
            <Field label="Coluna de data">
              <select style={inputStyle} value={mapping.date} onChange={(e) => setMapping((m) => ({ ...m, date: e.target.value }))}>
                {csvHeaders.map((h) => <option key={h} value={h}>{h}</option>)}
              </select>
            </Field>
            <Field label="Coluna de descrição">
              <select style={inputStyle} value={mapping.description} onChange={(e) => setMapping((m) => ({ ...m, description: e.target.value }))}>
                {csvHeaders.map((h) => <option key={h} value={h}>{h}</option>)}
              </select>
            </Field>
            <Field label="Coluna de valor">
              <select style={inputStyle} value={mapping.amount} onChange={(e) => setMapping((m) => ({ ...m, amount: e.target.value }))}>
                {csvHeaders.map((h) => <option key={h} value={h}>{h}</option>)}
              </select>
            </Field>
          </div>
          <div style={{ fontSize: 11, color: C.textFaint, marginBottom: 12 }}>Valores negativos viram despesa e positivos viram receita automaticamente.</div>
          <div style={{ display: "flex", gap: 8 }}>
            <button onClick={reset} style={btnGhost2()}>Cancelar</button>
            <button onClick={confirmMapping} style={btnPrimary()}>Continuar</button>
          </div>
        </Card>
      )}

      {stage === "preview" && (
        <div>
          <Card style={{ marginBottom: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ fontSize: 12, color: C.textMuted }}>{includedCount} de {preview.length} transações serão importadas</div>
              <Field label="">
                <select style={inputStyle} value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                  {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </Field>
            </div>
          </Card>
          <Card style={{ padding: 0, maxHeight: 380, overflowY: "auto" }}>
            {preview.map((r, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 16px", borderBottom: i < preview.length - 1 ? `1px solid ${C.borderSoft}` : "none", opacity: r.include ? 1 : 0.4 }}>
                <input type="checkbox" checked={r.include} onChange={() => toggleRow(i)} style={{ accentColor: C.gold }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.description}</div>
                  <div style={{ fontSize: 11, color: C.textMuted, display: "flex", alignItems: "center", gap: 6 }}>
                    {r.date} {r.duplicate && <span style={{ display: "flex", alignItems: "center", gap: 3, color: C.gold }}><CircleAlert size={11} /> possível duplicata</span>}
                  </div>
                </div>
                {r.amount < 0 && (
                  <select style={{ ...inputStyle, width: 130, padding: "5px 8px", fontSize: 11 }} value={r.category} onChange={(e) => setRowCategory(i, e.target.value)}>
                    {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                )}
                <div style={{ fontSize: 13, fontWeight: 500, color: r.amount >= 0 ? C.teal : C.text, minWidth: 90, textAlign: "right" }}>
                  {r.amount >= 0 ? "+" : "-"}{fmt(Math.abs(r.amount))}
                </div>
              </div>
            ))}
          </Card>
          <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
            <button onClick={reset} style={btnGhost2()}>Cancelar</button>
            <button onClick={finishImport} disabled={includedCount === 0} style={{ ...btnPrimary(), opacity: includedCount === 0 ? 0.5 : 1 }}>
              Importar {includedCount} transações
            </button>
          </div>
        </div>
      )}

      {stage === "done" && (
        <Card>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "30px 10px", gap: 10 }}>
            <div style={{ width: 40, height: 40, borderRadius: 10, background: C.tealSoft, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Check size={18} color={C.teal} />
            </div>
            <div style={{ fontSize: 13 }}>Importação concluída.</div>
            <button onClick={reset} style={btnGhost()}>Importar outro arquivo</button>
          </div>
        </Card>
      )}
    </div>
  );
}

function Goals({ goals, onAdd, onDelete, onContribute }) {
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
        <div style={{ fontSize: 14, fontWeight: 500 }}>Metas financeiras</div>
        <button onClick={onAdd} style={btnPrimary()}><Plus size={13} /> Nova meta</button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 12 }}>
        {goals.map((g) => {
          const pct = Math.min(100, Math.round((g.current / g.target) * 100));
          const remaining = Math.max(0, g.target - g.current);
          const days = daysBetween(new Date(), new Date(g.deadline));
          const perDay = remaining / days;
          const perWeek = perDay * 7;
          const perMonth = perDay * 30;
          return (
            <Card key={g.id} style={{ position: "relative" }}>
              <button onClick={() => onDelete(g.id)} style={iconBtn()} aria-label="Excluir meta"><Trash2 size={13} /></button>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                <Target size={14} color={C.gold} /><span style={{ fontSize: 13, fontWeight: 500 }}>{g.name}</span>
              </div>
              <div style={{ fontSize: 11, color: C.textMuted, marginBottom: 12 }}>até {new Date(g.deadline).toLocaleDateString("pt-BR")}</div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 6 }}>
                <span>{fmt(g.current)}</span><span style={{ color: C.textMuted }}>{fmt(g.target)}</span>
              </div>
              <div style={{ height: 6, background: C.surfaceAlt, borderRadius: 3, overflow: "hidden", marginBottom: 14 }}>
                <div style={{ height: "100%", width: `${pct}%`, background: C.gold, borderRadius: 3 }} />
              </div>
              {remaining > 0 ? (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginBottom: 12 }}>
                  <SuggestBox label="por dia" value={fmt(perDay)} />
                  <SuggestBox label="por semana" value={fmt(perWeek)} />
                  <SuggestBox label="por mês" value={fmt(perMonth)} />
                </div>
              ) : (
                <div style={{ fontSize: 12, color: C.teal, marginBottom: 12 }}>Meta concluída 🎯</div>
              )}
              <button onClick={() => onContribute(g.id, Math.round(perMonth) || 0)} style={btnGhost()}>+ Guardar sugestão mensal</button>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

function SuggestBox({ label, value }) {
  return (
    <div style={{ background: C.surfaceAlt, borderRadius: 8, padding: "8px 10px" }}>
      <div style={{ fontSize: 10, color: C.textMuted }}>{label}</div>
      <div style={{ fontSize: 12, fontWeight: 500 }}>{value}</div>
    </div>
  );
}

function buildFinancialContext(state, stats) {
  const accLines = state.accounts.map((a) => `- ${a.name} (${a.type}, ${a.currency}): ${fmt(a.balance, a.currency)}`).join("\n");
  const goalLines = state.goals.map((g) => `- ${g.name}: ${fmt(g.current)} de ${fmt(g.target)}, prazo ${g.deadline}`).join("\n") || "nenhuma";
  const budgetLines = state.budgets.map((b) => `- ${b.category}: limite ${fmt(b.limit)}, gasto ${fmt(stats.byCategory[b.category] || 0)}`).join("\n") || "nenhum";
  const subLines = state.subscriptions.map((s) => `- ${s.name}: ${fmt(s.amount)} (${s.frequency})`).join("\n") || "nenhuma";
  return `Você é o assistente financeiro do app Nexus Finance. Responda em português, de forma direta e prática, usando os dados reais abaixo. Nunca invente números que não estejam aqui.

Contas:
${accLines}

Patrimônio total (convertido): ${fmt(stats.totalBalance)}
Receitas do mês: ${fmt(stats.income)}
Despesas do mês: ${fmt(stats.expense)}
Saldo do mês: ${fmt(stats.net)}

Metas:
${goalLines}

Orçamentos:
${budgetLines}

Assinaturas recorrentes:
${subLines}`;
}

function AIAssistant({ state, stats }) {
  const [messages, setMessages] = useState([
    { role: "assistant", content: "Posso ver suas contas, metas e orçamentos. Pergunte algo como \"posso gastar R$300 hoje?\" ou \"onde estou desperdiçando dinheiro?\"" },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, loading]);

  async function send() {
    const text = input.trim();
    if (!text || loading) return;
    const newMessages = [...messages, { role: "user", content: text }];
    setMessages(newMessages);
    setInput("");
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          system: buildFinancialContext(state, stats),
          messages: newMessages.map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      if (!response.ok) throw new Error("request failed");
      const data = await response.json();
      const reply = data?.content?.map((c) => c.text || "").join("\n") || "Não consegui gerar uma resposta agora.";
      setMessages((m) => [...m, { role: "assistant", content: reply }]);
    } catch (e) {
      setError("Não consegui falar com a IA agora. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 14, display: "flex", alignItems: "center", gap: 6 }}>
        <Sparkles size={14} color={C.gold} /> IA financeira
      </div>
      <Card style={{ display: "flex", flexDirection: "column", height: 420, padding: 0 }}>
        <div style={{ flex: 1, overflowY: "auto", padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
          {messages.map((m, i) => (
            <div key={i} style={{ alignSelf: m.role === "user" ? "flex-end" : "flex-start", maxWidth: "80%" }}>
              <div style={{
                background: m.role === "user" ? C.goldSoft : C.surfaceAlt,
                color: m.role === "user" ? C.gold : C.text,
                borderRadius: 10, padding: "9px 12px", fontSize: 13, lineHeight: 1.5, whiteSpace: "pre-wrap",
              }}>
                {m.content}
              </div>
            </div>
          ))}
          {loading && <div style={{ fontSize: 12, color: C.textMuted }}>Analisando seus dados…</div>}
          {error && <div style={{ fontSize: 12, color: C.red }}>{error}</div>}
          <div ref={endRef} />
        </div>
        <div style={{ display: "flex", gap: 8, padding: 12, borderTop: `1px solid ${C.borderSoft}` }}>
          <input
            style={{ ...inputStyle, flex: 1 }}
            placeholder="Pergunte sobre suas finanças…"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && send()}
          />
          <button onClick={send} disabled={loading} style={{ ...btnPrimary(), opacity: loading ? 0.6 : 1 }}><Send size={13} /></button>
        </div>
      </Card>
    </div>
  );
}

function ModalShell({ title, onClose, children }) {
  return (
    <div style={{ marginTop: 20, background: C.surface, border: `1px solid ${C.border}`, borderRadius: 12, padding: 20, maxWidth: 420 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <span style={{ fontSize: 14, fontWeight: 500 }}>{title}</span>
        <button onClick={onClose} style={iconBtn()} aria-label="Fechar"><X size={14} /></button>
      </div>
      {children}
    </div>
  );
}

function Field({ label, children }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ fontSize: 11, color: C.textMuted, marginBottom: 5 }}>{label}</div>
      {children}
    </div>
  );
}

const inputStyle = { width: "100%", background: C.surfaceAlt, border: `1px solid ${C.border}`, borderRadius: 8, padding: "9px 10px", color: C.text, fontSize: 13, boxSizing: "border-box" };

function btnPrimary() {
  return { display: "flex", alignItems: "center", gap: 6, background: C.gold, color: "#1A1400", border: "none", borderRadius: 8, padding: "8px 14px", fontSize: 12, fontWeight: 500, cursor: "pointer" };
}
function btnGhost() {
  return { width: "100%", background: "transparent", color: C.gold, border: `1px solid ${C.goldSoft}`, borderRadius: 8, padding: "8px 12px", fontSize: 12, fontWeight: 500, cursor: "pointer" };
}
function btnGhost2() {
  return { display: "flex", alignItems: "center", gap: 6, background: "transparent", color: C.textMuted, border: `1px solid ${C.border}`, borderRadius: 8, padding: "8px 14px", fontSize: 12, fontWeight: 500, cursor: "pointer" };
}
function iconBtn() {
  return { position: "absolute", top: 14, right: 14, background: "transparent", border: "none", color: C.textFaint, cursor: "pointer", padding: 2 };
}

function TxModal({ accounts, onClose, onSubmit }) {
  const [kind, setKind] = useState("expense");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [accountId, setAccountId] = useState(accounts[0]?.id || "");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const valid = description.trim() && Number(amount) > 0 && accountId;

  return (
    <ModalShell title="Nova transação" onClose={onClose}>
      <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
        {["expense", "income"].map((k) => (
          <button key={k} onClick={() => setKind(k)} style={{ flex: 1, padding: "8px", borderRadius: 8, fontSize: 12, cursor: "pointer", border: `1px solid ${kind === k ? C.gold : C.border}`, background: kind === k ? C.goldSoft : "transparent", color: kind === k ? C.gold : C.textMuted }}>
            {k === "expense" ? "Despesa" : "Receita"}
          </button>
        ))}
      </div>
      <Field label="Descrição"><input style={inputStyle} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ex: Supermercado" /></Field>
      <Field label="Valor (R$)"><input style={inputStyle} type="number" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0,00" /></Field>
      <Field label="Conta">
        <select style={inputStyle} value={accountId} onChange={(e) => setAccountId(e.target.value)}>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
      </Field>
      {kind === "expense" && (
        <Field label="Categoria">
          <select style={inputStyle} value={category} onChange={(e) => setCategory(e.target.value)}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </Field>
      )}
      <Field label="Data"><input style={inputStyle} type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      <button disabled={!valid} onClick={() => onSubmit({ kind, description, amount: Number(amount), category, accountId, date })} style={{ ...btnPrimary(), width: "100%", justifyContent: "center", opacity: valid ? 1 : 0.5, marginTop: 4 }}>
        Salvar transação
      </button>
    </ModalShell>
  );
}

function AcctModal({ onClose, onSubmit }) {
  const [name, setName] = useState("");
  const [type, setType] = useState("Banco");
  const [balance, setBalance] = useState("");
  const [color, setColor] = useState(ACCOUNT_COLORS[0]);
  const [currency, setCurrency] = useState("BRL");
  const [rate, setRate] = useState("1");
  const valid = name.trim();

  return (
    <ModalShell title="Nova conta" onClose={onClose}>
      <Field label="Nome"><input style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex: Nubank" /></Field>
      <Field label="Tipo">
        <select style={inputStyle} value={type} onChange={(e) => setType(e.target.value)}>
          {["Banco", "Carteira", "Dinheiro", "Investimento", "Cartão"].map((t) => <option key={t}>{t}</option>)}
        </select>
      </Field>
      <Field label="Saldo inicial"><input style={inputStyle} type="number" value={balance} onChange={(e) => setBalance(e.target.value)} placeholder="0,00" /></Field>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <Field label="Moeda">
          <select style={inputStyle} value={currency} onChange={(e) => setCurrency(e.target.value)}>
            {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="Taxa para BRL">
          <input style={inputStyle} type="number" step="0.01" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="1.00" />
        </Field>
      </div>
      <Field label="Cor">
        <div style={{ display: "flex", gap: 8 }}>
          {ACCOUNT_COLORS.map((c) => (
            <button key={c} onClick={() => setColor(c)} style={{ width: 22, height: 22, borderRadius: 6, background: c, border: color === c ? `2px solid ${C.text}` : "none", cursor: "pointer" }} />
          ))}
        </div>
      </Field>
      <button disabled={!valid} onClick={() => onSubmit({ name, type, balance: Number(balance) || 0, color, currency, rate: Number(rate) || 1 })} style={{ ...btnPrimary(), width: "100%", justifyContent: "center", opacity: valid ? 1 : 0.5, marginTop: 8 }}>
        Criar conta
      </button>
    </ModalShell>
  );
}

function GoalModal({ onClose, onSubmit }) {
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [current, setCurrent] = useState("");
  const [deadline, setDeadline] = useState("");
  const valid = name.trim() && Number(target) > 0 && deadline;

  return (
    <ModalShell title="Nova meta" onClose={onClose}>
      <Field label="Nome da meta"><input style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex: Viagem para o Chile" /></Field>
      <Field label="Valor desejado (R$)"><input style={inputStyle} type="number" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="0,00" /></Field>
      <Field label="Valor já guardado (R$)"><input style={inputStyle} type="number" value={current} onChange={(e) => setCurrent(e.target.value)} placeholder="0,00" /></Field>
      <Field label="Data final"><input style={inputStyle} type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} /></Field>
      <button disabled={!valid} onClick={() => onSubmit({ name, target: Number(target), current: Number(current) || 0, deadline })} style={{ ...btnPrimary(), width: "100%", justifyContent: "center", opacity: valid ? 1 : 0.5, marginTop: 8 }}>
        Criar meta
      </button>
    </ModalShell>
  );
}

function BudgetModal({ onClose, onSubmit }) {
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [limit, setLimit] = useState("");
  const valid = Number(limit) > 0;

  return (
    <ModalShell title="Novo limite de orçamento" onClose={onClose}>
      <Field label="Categoria">
        <select style={inputStyle} value={category} onChange={(e) => setCategory(e.target.value)}>
          {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </Field>
      <Field label="Limite mensal (R$)"><input style={inputStyle} type="number" value={limit} onChange={(e) => setLimit(e.target.value)} placeholder="0,00" /></Field>
      <button disabled={!valid} onClick={() => onSubmit({ category, limit: Number(limit) })} style={{ ...btnPrimary(), width: "100%", justifyContent: "center", opacity: valid ? 1 : 0.5, marginTop: 8 }}>
        Salvar orçamento
      </button>
    </ModalShell>
  );
}

function SubModal({ accounts, onClose, onSubmit }) {
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("Assinaturas");
  const [accountId, setAccountId] = useState(accounts[0]?.id || "");
  const [frequency, setFrequency] = useState("monthly");
  const [nextDate, setNextDate] = useState(new Date().toISOString().slice(0, 10));
  const valid = name.trim() && Number(amount) > 0 && accountId;

  return (
    <ModalShell title="Nova recorrência" onClose={onClose}>
      <Field label="Nome"><input style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex: Netflix" /></Field>
      <Field label="Valor (R$)"><input style={inputStyle} type="number" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0,00" /></Field>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <Field label="Categoria">
          <select style={inputStyle} value={category} onChange={(e) => setCategory(e.target.value)}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="Frequência">
          <select style={inputStyle} value={frequency} onChange={(e) => setFrequency(e.target.value)}>
            <option value="weekly">Semanal</option>
            <option value="monthly">Mensal</option>
            <option value="yearly">Anual</option>
          </select>
        </Field>
      </div>
      <Field label="Conta">
        <select style={inputStyle} value={accountId} onChange={(e) => setAccountId(e.target.value)}>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
      </Field>
      <Field label="Próxima cobrança"><input style={inputStyle} type="date" value={nextDate} onChange={(e) => setNextDate(e.target.value)} /></Field>
      <button disabled={!valid} onClick={() => onSubmit({ name, amount: Number(amount), category, accountId, frequency, nextDate })} style={{ ...btnPrimary(), width: "100%", justifyContent: "center", opacity: valid ? 1 : 0.5, marginTop: 8 }}>
        Criar recorrência
      </button>
    </ModalShell>
  );
}
