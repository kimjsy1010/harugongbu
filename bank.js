(() => {
  'use strict';

  const products = [
    { id: 'deposit-30', name: '30일 예금', days: 30, rate: 10 },
    { id: 'deposit-60', name: '60일 예금', days: 60, rate: 15 },
    { id: 'deposit-90', name: '90일 예금', days: 90, rate: 20 },
    { id: 'savings-30', name: '30일 적금', days: 30, rate: 20, installment: 5 }
  ];
  const findProduct = id => products.find(product => product.id === id);
  const date = (now = Date.now()) => new Date(now + 9 * 3600_000).toISOString().slice(0, 10);
  function shift(day, days) {
    const time = new Date(`${day}T00:00:00Z`);
    time.setUTCDate(time.getUTCDate() + days);
    return time.toISOString().slice(0, 10);
  }

  function quote(product, amount) {
    const { days, rate, installment } = product;
    const principal = installment ? installment * days : amount;
    if (!Number.isSafeInteger(principal) || principal < 1) return null;
    // One 30-day month at the contract rate. Each installment starts earning on its payment day.
    const interest = Number(installment
      ? BigInt(principal) * BigInt(rate) * BigInt(days + 1) / 6000n
      : BigInt(principal) * BigInt(rate) * BigInt(days) / 3000n);
    const total = principal + interest;
    return Number.isSafeInteger(total) ? { principal, interest, total } : null;
  }

  const balance = child => Number.isSafeInteger(child.stars) ? child.stars : 0;
  const ledger = child => child.starBank ?? { accounts: [], history: [] };

  function receipt(account, status, day) {
    const qualified = !account.installment || account.paid === account.days;
    const interest = status === 'matured' && qualified ? account.interest : 0;
    return { id: account.id, productId: account.productId, day, status, principal: account.principal, interest };
  }

  function settle(child, through) {
    const saved = ledger(child);
    if (!saved.accounts.length) return {};
    let accounts = saved.accounts;
    let history = saved.history;
    let stars = balance(child);
    let changed = false;
    // Process due events in date order so a later payout cannot cover an earlier missed payment.
    const due = account => account.nextDue || account.maturesOn;
    let day = accounts.map(due).sort()[0];
    while (day <= through && accounts.length) {
      const matured = accounts.filter(account => account.maturesOn === day);
      if (matured.length) {
        const receipts = matured.map(account => receipt(account, 'matured', day));
        for (const item of receipts) stars += item.principal + item.interest;
        history = [...receipts, ...history].slice(0, 12);
        accounts = accounts.filter(account => account.maturesOn !== day);
        changed = true;
      }
      accounts = accounts.map(account => {
        if (account.nextDue !== day) return account;
        const paid = stars >= account.installment;
        // A payment that is still due today can be made with stars earned later today.
        if (!paid && day === through) return account;
        if (paid) stars -= account.installment;
        changed = true;
        const nextDue = shift(day, 1);
        return {
          ...account, nextDue: nextDue < account.maturesOn ? nextDue : '',
          principal: account.principal + (paid ? account.installment : 0),
          paid: account.paid + Number(paid), missed: account.missed + Number(!paid)
        };
      });
      day = accounts.map(due).filter(next => next > day).sort()[0];
    }
    return changed ? { stars, starBank: { accounts, history } } : {};
  }

  function open(child, { productId, amount, id }, day) {
    const product = findProduct(productId);
    const terms = product && quote(product, amount);
    if (!terms) return { status: 'invalid' };
    const saved = ledger(child);
    if ([...saved.accounts, ...saved.history].some(account => account.id === id)) return { status: 'opened' };
    const { days, rate, installment } = product;
    const stars = balance(child);
    const principal = installment || terms.principal;
    if (stars < principal) return { status: 'insufficient' };
    const account = { id, productId, rate, days, principal, interest: terms.interest, maturesOn: shift(day, days) };
    if (installment) Object.assign(account, { installment, paid: 1, missed: 0, nextDue: shift(day, 1) });
    return {
      status: 'opened',
      fields: { stars: stars - principal, starBank: { ...saved, accounts: [...saved.accounts, account] } }
    };
  }

  function cancel(child, id, day) {
    const { accounts, history } = ledger(child);
    const account = accounts.find(entry => entry.id === id);
    if (!account) return { status: 'closed' };
    return {
      status: 'cancelled', principal: account.principal,
      fields: {
        stars: balance(child) + account.principal,
        starBank: {
          accounts: accounts.filter(entry => entry.id !== id),
          history: [receipt(account, 'cancelled', day), ...history].slice(0, 12)
        }
      }
    };
  }

  window.haruBank = { products, findProduct, date, shift, quote, ledger, settle, open, cancel };
})();
