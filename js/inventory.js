(function () {
  'use strict';

  var STORAGE_KEY = 'saniya-tools-inventory-v1';
  var HISTORY_KEY = 'saniya-tools-inventory-history-v1';
  var TENDER_KEY = 'saniya-tools-tender-v1';

  var seedItems = [
    {
      id: 'ST-HWT-001',
      name: 'Hydraulic Torque Wrench',
      category: 'Hydraulic Tools',
      supplier: 'Saniya Tools',
      location: 'Rack A1',
      quantity: 12,
      reorder: 4,
      unitCost: 42500,
      sellPrice: 52000,
      notes: 'Square drive model for heavy bolting jobs',
    },
    {
      id: 'ST-PMP-014',
      name: 'Electric Hydraulic Pump',
      category: 'Power Packs',
      supplier: 'Saniya Tools',
      location: 'Rack B2',
      quantity: 7,
      reorder: 3,
      unitCost: 68000,
      sellPrice: 78500,
      notes: '230V power pack with quick couplers',
    },
    {
      id: 'ST-SKT-220',
      name: 'Impact Socket Set',
      category: 'Accessories',
      supplier: 'Local Vendor',
      location: 'Bin C4',
      quantity: 28,
      reorder: 10,
      unitCost: 1850,
      sellPrice: 2650,
      notes: 'Metric sizes for industrial maintenance',
    },
    {
      id: 'ST-BLT-090',
      name: 'Bolt Tensioner Kit',
      category: 'Bolting Tools',
      supplier: 'Saniya Tools',
      location: 'Rack A3',
      quantity: 3,
      reorder: 4,
      unitCost: 93000,
      sellPrice: 112000,
      notes: 'Needs reorder attention',
    },
  ];

  var state = {
    items: loadItems(),
    history: loadHistory(),
    query: '',
    category: 'all',
    status: 'all',
    sort: 'name',
    editingId: null,
    tender: loadTender(),
  };

  function ready(callback) {
    if (document.readyState !== 'loading') {
      callback();
      return;
    }
    document.addEventListener('DOMContentLoaded', callback);
  }

  function currency(value) {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(Number(value) || 0);
  }

  function loadItems() {
    try {
      var saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      return Array.isArray(saved) && saved.length ? saved : seedItems;
    } catch (error) {
      return seedItems;
    }
  }

  function loadHistory() {
    try {
      var saved = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
      return Array.isArray(saved) ? saved : [];
    } catch (error) {
      return [];
    }
  }

  function loadTender() {
    try {
      var saved = JSON.parse(localStorage.getItem(TENDER_KEY) || 'null');
      if (saved && Array.isArray(saved.lines)) {
        return {
          name: saved.name || '',
          client: saved.client || '',
          ref: saved.ref || '',
          gst: Number(saved.gst == null ? 18 : saved.gst),
          lines: saved.lines.map(normalizeTenderLine).filter(function (line) {
            return line.itemId && line.quantity > 0;
          }),
        };
      }
    } catch (error) {
      return emptyTender();
    }
    return emptyTender();
  }

  function emptyTender() {
    return {
      name: '',
      client: '',
      ref: '',
      gst: 18,
      lines: [],
    };
  }

  function persist() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.items));
    localStorage.setItem(HISTORY_KEY, JSON.stringify(state.history.slice(0, 80)));
    localStorage.setItem(TENDER_KEY, JSON.stringify(state.tender));
  }

  function getStatus(item) {
    if (item.quantity <= 0) {
      return 'out';
    }
    if (item.quantity <= item.reorder) {
      return 'low';
    }
    return 'ok';
  }

  function getFilteredItems() {
    var query = state.query.trim().toLowerCase();
    var items = state.items.filter(function (item) {
      var haystack = [item.id, item.name, item.category, item.supplier, item.location, item.notes].join(' ').toLowerCase();
      var matchesQuery = !query || haystack.indexOf(query) > -1;
      var matchesCategory = state.category === 'all' || item.category === state.category;
      var matchesStatus = state.status === 'all' || getStatus(item) === state.status;
      return matchesQuery && matchesCategory && matchesStatus;
    });

    items.sort(function (a, b) {
      if (state.sort === 'stock') {
        return a.quantity - b.quantity;
      }
      if (state.sort === 'value') {
        return b.quantity * b.unitCost - a.quantity * a.unitCost;
      }
      if (state.sort === 'status') {
        return getStatus(a).localeCompare(getStatus(b));
      }
      return a.name.localeCompare(b.name);
    });

    return items;
  }

  function uniqueCategories() {
    return Array.from(new Set(state.items.map(function (item) {
      return item.category;
    }).filter(Boolean))).sort();
  }

  function renderCategoryOptions() {
    var filter = document.getElementById('categoryFilter');
    var form = document.getElementById('itemCategory');
    var categories = uniqueCategories();

    filter.innerHTML = '<option value="all">All categories</option>' + categories.map(function (category) {
      return '<option value="' + escapeHtml(category) + '">' + escapeHtml(category) + '</option>';
    }).join('');
    filter.value = state.category;

    form.innerHTML = categories.map(function (category) {
      return '<option value="' + escapeHtml(category) + '">' + escapeHtml(category) + '</option>';
    }).join('') + '<option value="new">Add new category...</option>';
  }

  function renderTenderItemOptions() {
    var select = document.getElementById('tenderItemSelect');
    if (!select) {
      return;
    }
    if (!state.items.length) {
      select.innerHTML = '<option value="">No inventory items</option>';
      return;
    }
    select.innerHTML = state.items.slice().sort(function (a, b) {
      return a.name.localeCompare(b.name);
    }).map(function (item) {
      return '<option value="' + escapeHtml(item.id) + '">' + escapeHtml(item.name) + ' - ' + escapeHtml(item.id) + ' (' + Number(item.quantity || 0) + ' available)</option>';
    }).join('');
  }

  function renderMetrics() {
    var totalSkus = state.items.length;
    var totalUnits = state.items.reduce(function (sum, item) {
      return sum + Number(item.quantity || 0);
    }, 0);
    var stockValue = state.items.reduce(function (sum, item) {
      return sum + Number(item.quantity || 0) * Number(item.unitCost || 0);
    }, 0);
    var lowCount = state.items.filter(function (item) {
      return getStatus(item) !== 'ok';
    }).length;

    document.getElementById('metricSkus').textContent = totalSkus;
    document.getElementById('metricUnits').textContent = totalUnits;
    document.getElementById('metricValue').textContent = currency(stockValue);
    document.getElementById('metricLow').textContent = lowCount;
  }

  function renderTable() {
    var tbody = document.getElementById('inventoryTableBody');
    var items = getFilteredItems();

    if (!items.length) {
      tbody.innerHTML = '<tr><td colspan="8"><div class="empty-state">No inventory items match the current filters.</div></td></tr>';
      return;
    }

    tbody.innerHTML = items.map(function (item) {
      var status = getStatus(item);
      var label = status === 'ok' ? 'In stock' : status === 'low' ? 'Low stock' : 'Out';
      return [
        '<tr>',
        '<td><span class="sku-title">' + escapeHtml(item.name) + '</span><span class="sku-meta">' + escapeHtml(item.id) + '</span></td>',
        '<td>' + escapeHtml(item.category) + '</td>',
        '<td>' + escapeHtml(item.location || '-') + '</td>',
        '<td><strong>' + Number(item.quantity || 0) + '</strong><span class="sku-meta">Reorder at ' + Number(item.reorder || 0) + '</span></td>',
        '<td>' + currency(item.unitCost) + '<span class="sku-meta">Sell ' + currency(item.sellPrice) + '</span></td>',
        '<td>' + currency(Number(item.quantity || 0) * Number(item.unitCost || 0)) + '</td>',
        '<td><span class="inventory-pill ' + status + '">' + label + '</span></td>',
        '<td><div class="row-actions">',
        '<button class="icon-btn" data-action="in" data-id="' + escapeHtml(item.id) + '" title="Stock in"><i class="fa fa-plus"></i></button>',
        '<button class="icon-btn" data-action="out" data-id="' + escapeHtml(item.id) + '" title="Stock out"><i class="fa fa-minus"></i></button>',
        '<button class="icon-btn" data-action="edit" data-id="' + escapeHtml(item.id) + '" title="Edit item"><i class="fa fa-pencil"></i></button>',
        '<button class="icon-btn danger" data-action="delete" data-id="' + escapeHtml(item.id) + '" title="Delete item"><i class="fa fa-trash"></i></button>',
        '</div></td>',
        '</tr>',
      ].join('');
    }).join('');
  }

  function renderAlerts() {
    var list = document.getElementById('lowStockList');
    var alerts = state.items.filter(function (item) {
      return getStatus(item) !== 'ok';
    }).sort(function (a, b) {
      return a.quantity - b.quantity;
    });

    if (!alerts.length) {
      list.innerHTML = '<li><div><strong>All stock levels are healthy.</strong><br><span>No reorder alerts right now.</span></div></li>';
      return;
    }

    list.innerHTML = alerts.map(function (item) {
      return '<li><div><strong>' + escapeHtml(item.name) + '</strong><br><span>' + escapeHtml(item.id) + ' in ' + escapeHtml(item.location || '-') + '</span></div><span>' + Number(item.quantity || 0) + ' left</span></li>';
    }).join('');
  }

  function renderHistory() {
    var list = document.getElementById('activityList');
    if (!state.history.length) {
      list.innerHTML = '<li><div><strong>No stock movement yet.</strong><br><span>Adjustments and item edits will appear here.</span></div></li>';
      return;
    }

    list.innerHTML = state.history.slice(0, 8).map(function (entry) {
      return '<li><div><strong>' + escapeHtml(entry.title) + '</strong><br><span>' + escapeHtml(entry.detail) + '</span></div><span>' + escapeHtml(entry.date) + '</span></li>';
    }).join('');
  }

  function analyseTender() {
    var remaining = {};
    state.items.forEach(function (item) {
      remaining[item.id] = Number(item.quantity || 0);
    });

    var totals = {
      required: 0,
      present: 0,
      pending: 0,
      availableCost: 0,
      pendingCost: 0,
      quoteSubtotal: 0,
      gstAmount: 0,
      quoteTotal: 0,
      margin: 0,
    };

    var lines = state.tender.lines.map(function (line) {
      var item = findItem(line.itemId);
      var required = Math.max(0, Number(line.quantity || 0));
      var availableBefore = item ? Math.max(0, remaining[item.id] || 0) : 0;
      var present = Math.min(required, availableBefore);
      var pending = Math.max(0, required - present);
      if (item) {
        remaining[item.id] = Math.max(0, availableBefore - present);
      }
      var unitCost = item ? Number(item.unitCost || 0) : 0;
      var quotePrice = item ? Number(item.sellPrice || item.unitCost || 0) : 0;
      var availableCost = present * unitCost;
      var pendingCost = pending * unitCost;
      var quote = required * quotePrice;
      var status = pending === 0 ? 'ready' : present > 0 ? 'partial' : 'pending';

      totals.required += required;
      totals.present += present;
      totals.pending += pending;
      totals.availableCost += availableCost;
      totals.pendingCost += pendingCost;
      totals.quoteSubtotal += quote;

      return {
        line: line,
        item: item,
        required: required,
        present: present,
        pending: pending,
        unitCost: unitCost,
        quotePrice: quotePrice,
        quote: quote,
        availableCost: availableCost,
        pendingCost: pendingCost,
        status: status,
      };
    });

    totals.gstAmount = totals.quoteSubtotal * Math.max(0, Number(state.tender.gst || 0)) / 100;
    totals.quoteTotal = totals.quoteSubtotal + totals.gstAmount;
    totals.margin = totals.quoteSubtotal - (totals.availableCost + totals.pendingCost);

    return {
      lines: lines,
      totals: totals,
      fulfilment: totals.required ? Math.round((totals.present / totals.required) * 100) : 0,
    };
  }

  function renderTender() {
    var analysis = analyseTender();
    var tbody = document.getElementById('tenderTableBody');
    if (!tbody) {
      return;
    }

    document.getElementById('tenderName').value = state.tender.name;
    document.getElementById('tenderClient').value = state.tender.client;
    document.getElementById('tenderRef').value = state.tender.ref;
    document.getElementById('tenderGst').value = state.tender.gst;
    document.getElementById('tenderFulfilment').textContent = analysis.fulfilment + '%';
    document.getElementById('tenderPresent').textContent = analysis.totals.present;
    document.getElementById('tenderPending').textContent = analysis.totals.pending;
    document.getElementById('tenderValue').textContent = currency(analysis.totals.quoteTotal);
    document.getElementById('tenderAvailableCost').textContent = currency(analysis.totals.availableCost);
    document.getElementById('tenderPendingCost').textContent = currency(analysis.totals.pendingCost);
    document.getElementById('tenderMargin').textContent = currency(analysis.totals.margin);
    document.getElementById('tenderStatus').textContent = analysis.totals.pending ? 'Procurement pending' : analysis.totals.required ? 'Ready to fulfil' : 'Draft';

    if (!analysis.lines.length) {
      tbody.innerHTML = '<tr><td colspan="8"><div class="empty-state">Add tender requirements to see present stock, pending procurement, and costing.</div></td></tr>';
      return;
    }

    tbody.innerHTML = analysis.lines.map(function (row) {
      var item = row.item;
      var statusLabel = row.status === 'ready' ? 'Ready' : row.status === 'partial' ? 'Partial' : 'Pending';
      var statusClass = row.status === 'ready' ? 'ok' : row.status === 'partial' ? 'low' : 'out';
      return [
        '<tr>',
        '<td><span class="sku-title">' + escapeHtml(item ? item.name : 'Missing inventory item') + '</span><span class="sku-meta">' + escapeHtml(row.line.itemId) + (row.line.notes ? ' - ' + escapeHtml(row.line.notes) : '') + '</span></td>',
        '<td><strong>' + row.required + '</strong></td>',
        '<td>' + row.present + '</td>',
        '<td>' + row.pending + '</td>',
        '<td>' + currency(row.unitCost) + '<span class="sku-meta">Sell ' + currency(row.quotePrice) + '</span></td>',
        '<td>' + currency(row.quote) + '</td>',
        '<td><span class="inventory-pill ' + statusClass + '">' + statusLabel + '</span></td>',
        '<td><div class="row-actions"><button class="icon-btn danger" data-tender-remove="' + escapeHtml(row.line.uid) + '" title="Remove requirement"><i class="fa fa-trash"></i></button></div></td>',
        '</tr>',
      ].join('');
    }).join('');
  }

  function renderAll() {
    renderCategoryOptions();
    renderTenderItemOptions();
    renderMetrics();
    renderTable();
    renderAlerts();
    renderHistory();
    renderTender();
  }

  function openModal(item) {
    state.editingId = item ? item.id : null;
    document.getElementById('modalTitle').textContent = item ? 'Edit inventory item' : 'Add inventory item';
    document.getElementById('itemId').value = item ? item.id : makeSku();
    document.getElementById('itemId').disabled = Boolean(item);
    document.getElementById('itemName').value = item ? item.name : '';
    document.getElementById('itemCategory').value = item && uniqueCategories().indexOf(item.category) > -1 ? item.category : uniqueCategories()[0] || 'new';
    document.getElementById('newCategoryWrap').style.display = 'none';
    document.getElementById('newCategory').value = '';
    document.getElementById('itemSupplier').value = item ? item.supplier : 'Saniya Tools';
    document.getElementById('itemLocation').value = item ? item.location : '';
    document.getElementById('itemQuantity').value = item ? item.quantity : 0;
    document.getElementById('itemReorder').value = item ? item.reorder : 5;
    document.getElementById('itemUnitCost').value = item ? item.unitCost : 0;
    document.getElementById('itemSellPrice').value = item ? item.sellPrice : 0;
    document.getElementById('itemNotes').value = item ? item.notes : '';
    document.getElementById('itemModal').classList.add('is-open');
    document.getElementById('itemName').focus();
  }

  function closeModal() {
    document.getElementById('itemModal').classList.remove('is-open');
    state.editingId = null;
  }

  function saveItem(event) {
    event.preventDefault();
    var categorySelect = document.getElementById('itemCategory');
    var category = categorySelect.value === 'new'
      ? document.getElementById('newCategory').value.trim()
      : categorySelect.value;

    var item = {
      id: document.getElementById('itemId').value.trim().toUpperCase(),
      name: document.getElementById('itemName').value.trim(),
      category: category || 'General',
      supplier: document.getElementById('itemSupplier').value.trim() || 'Saniya Tools',
      location: document.getElementById('itemLocation').value.trim(),
      quantity: Math.max(0, Number(document.getElementById('itemQuantity').value || 0)),
      reorder: Math.max(0, Number(document.getElementById('itemReorder').value || 0)),
      unitCost: Math.max(0, Number(document.getElementById('itemUnitCost').value || 0)),
      sellPrice: Math.max(0, Number(document.getElementById('itemSellPrice').value || 0)),
      notes: document.getElementById('itemNotes').value.trim(),
    };

    if (!item.id || !item.name) {
      toast('SKU and item name are required.');
      return;
    }

    var duplicate = state.items.some(function (existing) {
      return existing.id === item.id && existing.id !== state.editingId;
    });

    if (duplicate) {
      toast('That SKU already exists.');
      return;
    }

    if (state.editingId) {
      state.items = state.items.map(function (existing) {
        return existing.id === state.editingId ? item : existing;
      });
      addHistory('Updated ' + item.name, item.id + ' details were edited');
    } else {
      state.items.unshift(item);
      addHistory('Added ' + item.name, item.id + ' created with ' + item.quantity + ' units');
    }

    persist();
    closeModal();
    renderAll();
    toast('Inventory saved.');
  }

  function adjustStock(id, direction) {
    var item = state.items.find(function (candidate) {
      return candidate.id === id;
    });
    if (!item) {
      return;
    }

    var label = direction === 'in' ? 'Stock in quantity' : 'Stock out quantity';
    var raw = window.prompt(label + ' for ' + item.name, '1');
    if (raw === null) {
      return;
    }
    var amount = Math.max(0, Number(raw));
    if (!amount) {
      toast('Enter a valid quantity.');
      return;
    }

    if (direction === 'out' && amount > item.quantity) {
      toast('Cannot remove more stock than available.');
      return;
    }

    item.quantity = direction === 'in' ? item.quantity + amount : item.quantity - amount;
    addHistory((direction === 'in' ? 'Stock in: ' : 'Stock out: ') + item.name, amount + ' units ' + (direction === 'in' ? 'added to' : 'removed from') + ' ' + item.id);
    persist();
    renderAll();
    toast('Stock updated.');
  }

  function deleteItem(id) {
    var item = state.items.find(function (candidate) {
      return candidate.id === id;
    });
    if (!item || !window.confirm('Delete ' + item.name + ' from inventory?')) {
      return;
    }
    state.items = state.items.filter(function (candidate) {
      return candidate.id !== id;
    });
    addHistory('Deleted ' + item.name, item.id + ' removed from inventory');
    persist();
    renderAll();
    toast('Item deleted.');
  }

  function findItem(id) {
    return state.items.find(function (candidate) {
      return candidate.id === id;
    });
  }

  function normalizeTenderLine(line) {
    return {
      uid: String(line.uid || ('TL-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7))),
      itemId: String(line.itemId || '').trim().toUpperCase(),
      quantity: Math.max(0, Number(line.quantity || 0)),
      notes: String(line.notes || '').trim(),
    };
  }

  function updateTenderMeta() {
    state.tender.name = document.getElementById('tenderName').value.trim();
    state.tender.client = document.getElementById('tenderClient').value.trim();
    state.tender.ref = document.getElementById('tenderRef').value.trim();
    state.tender.gst = Math.max(0, Number(document.getElementById('tenderGst').value || 0));
    persist();
    renderTender();
  }

  function addTenderLine() {
    var itemId = document.getElementById('tenderItemSelect').value;
    var quantity = Math.max(0, Number(document.getElementById('tenderQuantity').value || 0));
    var notes = document.getElementById('tenderNotes').value.trim();
    if (!itemId || !quantity) {
      toast('Select an item and enter required quantity.');
      return;
    }
    state.tender.lines.push(normalizeTenderLine({
      itemId: itemId,
      quantity: quantity,
      notes: notes,
    }));
    document.getElementById('tenderQuantity').value = 1;
    document.getElementById('tenderNotes').value = '';
    persist();
    renderTender();
    toast('Tender requirement added.');
  }

  function addTenderLines(lines, sourceLabel) {
    var added = 0;
    var unmatched = [];
    lines.forEach(function (line) {
      var match = matchInventoryItem(line.text);
      if (!match) {
        unmatched.push(line.raw || line.text);
        return;
      }
      state.tender.lines.push(normalizeTenderLine({
        itemId: match.id,
        quantity: line.quantity,
        notes: line.notes || sourceLabel || '',
      }));
      added += 1;
    });
    persist();
    renderTender();
    renderPdfPreview(added, unmatched, sourceLabel);
    toast(added + ' tender line' + (added === 1 ? '' : 's') + ' added' + (unmatched.length ? ', ' + unmatched.length + ' unmatched.' : '.'));
  }

  function parseTenderText(text) {
    return String(text || '').split(/\n+/).map(parseTenderLine).filter(Boolean);
  }

  function parseTenderLine(rawLine) {
    var raw = String(rawLine || '').trim();
    if (!raw || raw.length < 3) {
      return null;
    }
    var line = raw.replace(/\s+/g, ' ');
    var quantity = 0;
    var quantityMatch = line.match(/(?:qty|quantity|required|reqd\.?|nos?\.?)\s*[:\-]?\s*(\d+(?:\.\d+)?)/i)
      || line.match(/(?:^|[\s,;\-])(\d+(?:\.\d+)?)\s*(?:nos?|no\.|pcs?|pieces?|sets?|kits?|units?|qty)\b/i)
      || line.match(/[,;]\s*(\d+(?:\.\d+)?)\s*[,;]/)
      || line.match(/[,;]\s*(\d+(?:\.\d+)?)\s*$/);
    if (quantityMatch) {
      quantity = Math.ceil(Number(quantityMatch[1]));
    }
    if (!quantity) {
      return null;
    }
    var text = line
      .replace(/(?:qty|quantity|required|reqd\.?|nos?\.?)\s*[:\-]?\s*\d+(?:\.\d+)?/ig, ' ')
      .replace(/\b\d+(?:\.\d+)?\s*(?:nos?|no\.|pcs?|pieces?|sets?|kits?|units?|qty)\b/ig, ' ')
      .replace(/[,;]\s*\d+(?:\.\d+)?\s*[,;]/, ' ')
      .replace(/[,;]\s*\d+(?:\.\d+)?\s*$/, ' ')
      .replace(/\s*[-,:;]\s*/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return {
      raw: raw,
      text: text || raw,
      quantity: quantity,
      notes: raw,
    };
  }

  function matchInventoryItem(text) {
    var needle = normalizeSearch(text);
    if (!needle) {
      return null;
    }
    var directSku = state.items.find(function (item) {
      return needle.indexOf(normalizeSearch(item.id)) > -1;
    });
    if (directSku) {
      return directSku;
    }
    var words = needle.split(' ').filter(function (word) {
      return word.length > 2 && ['the', 'and', 'for', 'with', 'supply', 'tender'].indexOf(word) === -1;
    });
    var best = null;
    var bestScore = 0;
    state.items.forEach(function (item) {
      var haystack = normalizeSearch([item.name, item.id, item.category, item.notes].join(' '));
      var score = words.reduce(function (sum, word) {
        return sum + (haystack.indexOf(word) > -1 ? 1 : 0);
      }, 0);
      if (needle.indexOf(normalizeSearch(item.name)) > -1) {
        score += 4;
      }
      if (score > bestScore) {
        bestScore = score;
        best = item;
      }
    });
    return bestScore >= 2 ? best : null;
  }

  function normalizeSearch(value) {
    return String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }

  function extractPdfText(file) {
    var reader = new FileReader();
    reader.onload = function () {
      var bytes = new Uint8Array(reader.result);
      var chunks = [];
      for (var index = 0; index < bytes.length; index += 8192) {
        chunks.push(String.fromCharCode.apply(null, bytes.subarray(index, index + 8192)));
      }
      var raw = chunks.join('');
      var extracted = extractPdfStrings(raw);
      var lines = parseTenderText(extracted);
      if (!extracted.trim()) {
        renderPdfPreview(0, ['No readable text found. This may be a scanned/image-only PDF.'], 'PDF');
        toast('No readable PDF text found.');
        return;
      }
      if (!lines.length) {
        document.getElementById('pdfExtractPreview').textContent = extracted.slice(0, 3000);
        document.getElementById('pdfExtractStatus').textContent = 'Text found';
        toast('PDF text extracted, but no quantity lines were matched.');
        return;
      }
      addTenderLines(lines, 'PDF: ' + file.name);
    };
    reader.onerror = function () {
      toast('Could not read that PDF.');
    };
    reader.readAsArrayBuffer(file);
  }

  function extractPdfStrings(raw) {
    var output = [];
    var textObjectMatch;
    var textObjectRegex = /BT([\s\S]*?)ET/g;
    while ((textObjectMatch = textObjectRegex.exec(raw)) !== null) {
      var block = textObjectMatch[1];
      var literalMatch;
      var literalRegex = /\(((?:\\.|[^\\)])*)\)\s*Tj/g;
      while ((literalMatch = literalRegex.exec(block)) !== null) {
        output.push(decodePdfLiteral(literalMatch[1]));
      }
      var arrayMatch;
      var arrayRegex = /\[((?:.|\n|\r)*?)\]\s*TJ/g;
      while ((arrayMatch = arrayRegex.exec(block)) !== null) {
        var pieces = [];
        var pieceMatch;
        var pieceRegex = /\(((?:\\.|[^\\)])*)\)/g;
        while ((pieceMatch = pieceRegex.exec(arrayMatch[1])) !== null) {
          pieces.push(decodePdfLiteral(pieceMatch[1]));
        }
        if (pieces.length) {
          output.push(pieces.join(''));
        }
      }
    }
    if (!output.length) {
      output = (raw.match(/[A-Za-z0-9][A-Za-z0-9 .,&()\/+\-:%]{12,}/g) || []).slice(0, 250);
    }
    return output.join('\n').replace(/[^\x09\x0A\x0D\x20-\x7E]/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n');
  }

  function decodePdfLiteral(value) {
    return String(value || '')
      .replace(/\\n/g, '\n')
      .replace(/\\r/g, '\n')
      .replace(/\\t/g, ' ')
      .replace(/\\\(/g, '(')
      .replace(/\\\)/g, ')')
      .replace(/\\\\/g, '\\');
  }

  function renderPdfPreview(added, unmatched, sourceLabel) {
    var preview = document.getElementById('pdfExtractPreview');
    var status = document.getElementById('pdfExtractStatus');
    if (!preview || !status) {
      return;
    }
    status.textContent = added ? added + ' added' : 'Review';
    preview.innerHTML = '<strong>' + escapeHtml(sourceLabel || 'Tender import') + '</strong>\nAdded lines: ' + added + '\nUnmatched lines: ' + unmatched.length + (unmatched.length ? '\n\nUnmatched:\n- ' + unmatched.map(escapeHtml).join('\n- ') : '\n\nAll parsed lines matched inventory.');
  }

  function removeTenderLine(uid) {
    state.tender.lines = state.tender.lines.filter(function (line) {
      return line.uid !== uid;
    });
    persist();
    renderTender();
    toast('Tender requirement removed.');
  }

  function clearTender() {
    if (state.tender.lines.length && !window.confirm('Clear current tender draft?')) {
      return;
    }
    state.tender = emptyTender();
    persist();
    renderTender();
    toast('Tender draft cleared.');
  }

  function commitTenderStock() {
    var analysis = analyseTender();
    if (!analysis.totals.required) {
      toast('Add tender requirements first.');
      return;
    }
    if (!analysis.totals.present) {
      toast('No available stock to commit for this tender.');
      return;
    }
    var message = 'Commit ' + analysis.totals.present + ' available units to this tender? Inventory quantities will be reduced. Pending units will remain listed in the tender report.';
    if (!window.confirm(message)) {
      return;
    }
    analysis.lines.forEach(function (row) {
      if (!row.item || !row.present) {
        return;
      }
      row.item.quantity = Math.max(0, Number(row.item.quantity || 0) - row.present);
    });
    addHistory('Tender stock committed', (state.tender.ref || state.tender.name || 'Tender') + ': ' + analysis.totals.present + ' units allocated, ' + analysis.totals.pending + ' pending');
    persist();
    renderAll();
    toast('Inventory updated for tender.');
  }

  function tenderReportHtml() {
    var analysis = analyseTender();
    var reportDate = new Date().toLocaleString('en-IN');
    var name = state.tender.name || 'Tender Fulfilment Report';
    var client = state.tender.client || 'Client not specified';
    var ref = state.tender.ref || 'Not specified';
    var rows = analysis.lines.map(function (row, index) {
      var item = row.item;
      var status = row.status === 'ready' ? 'Present' : row.status === 'partial' ? 'Partly present' : 'Pending';
      return [
        '<tr>',
        '<td>' + (index + 1) + '</td>',
        '<td><strong>' + escapeHtml(item ? item.name : 'Missing inventory item') + '</strong><br>' + escapeHtml(row.line.itemId) + (row.line.notes ? '<br>' + escapeHtml(row.line.notes) : '') + '</td>',
        '<td>' + row.required + '</td>',
        '<td>' + row.present + '</td>',
        '<td>' + row.pending + '</td>',
        '<td>' + currency(row.unitCost) + '</td>',
        '<td>' + currency(row.quotePrice) + '</td>',
        '<td>' + currency(row.quote) + '</td>',
        '<td>' + status + '</td>',
        '</tr>',
      ].join('');
    }).join('') || '<tr><td colspan="9">No tender requirements entered.</td></tr>';

    return '<!doctype html><html><head><meta charset="utf-8"><title>' + escapeHtml(name) + '</title><link href="css/inventory.css" rel="stylesheet"><style>@page{size:A4;margin:14mm;}body{margin:0;background:#fff}.report-print-actions{position:sticky;top:0;padding:10px 28px;background:#111;color:#fff}.report-print-actions button{padding:9px 14px;border:0;border-radius:6px;background:#f4c430;font-weight:800}@media print{.report-print-actions{display:none}.report-document{padding:0}}</style></head><body><div class="report-print-actions"><button onclick="window.print()">Save / Print PDF</button></div><main class="report-document"><div class="report-head"><div><div class="report-brand">Saniya Tools</div><h1>' + escapeHtml(name) + '</h1><p>Inventory fulfilment and procurement report</p></div><div><strong>Date</strong><br>' + escapeHtml(reportDate) + '</div></div><section class="report-meta"><div><span>Client</span><strong>' + escapeHtml(client) + '</strong></div><div><span>Tender Ref</span><strong>' + escapeHtml(ref) + '</strong></div><div><span>GST</span><strong>' + Number(state.tender.gst || 0) + '%</strong></div><div><span>Status</span><strong>' + (analysis.totals.pending ? 'Procurement pending' : 'Ready to fulfil') + '</strong></div></section><section class="report-summary"><div><span>Fulfilment</span><strong>' + analysis.fulfilment + '%</strong></div><div><span>Present Units</span><strong>' + analysis.totals.present + '</strong></div><div><span>Pending Units</span><strong>' + analysis.totals.pending + '</strong></div><div><span>Subtotal</span><strong>' + currency(analysis.totals.quoteSubtotal) + '</strong></div><div><span>Total Incl. GST</span><strong>' + currency(analysis.totals.quoteTotal) + '</strong></div></section><h2>Line Item Status</h2><table class="report-table"><thead><tr><th>#</th><th>Requirement</th><th>Required</th><th>Present</th><th>Pending</th><th>Unit Cost</th><th>Quote Price</th><th>Quote</th><th>Status</th></tr></thead><tbody>' + rows + '</tbody></table><section class="report-summary"><div><span>Available stock cost</span><strong>' + currency(analysis.totals.availableCost) + '</strong></div><div><span>Pending procurement cost</span><strong>' + currency(analysis.totals.pendingCost) + '</strong></div><div><span>Estimated margin</span><strong>' + currency(analysis.totals.margin) + '</strong></div><div><span>GST amount</span><strong>' + currency(analysis.totals.gstAmount) + '</strong></div><div><span>Grand total</span><strong>' + currency(analysis.totals.quoteTotal) + '</strong></div></section><p class="report-note">Report generated from browser-stored Saniya Tools inventory. Present quantities are based on current stock at report time. Pending quantities require procurement or manufacturing before fulfilment.</p></main></body></html>';
  }

  function printTenderReport() {
    updateTenderMeta();
    if (!state.tender.lines.length) {
      toast('Add tender requirements before generating report.');
      return;
    }
    var reportWindow = window.open('', '_blank');
    if (!reportWindow) {
      toast('Allow popups to open the PDF report.');
      return;
    }
    reportWindow.document.open();
    reportWindow.document.write(tenderReportHtml());
    reportWindow.document.close();
    reportWindow.focus();
  }

  function addHistory(title, detail) {
    state.history.unshift({
      title: title,
      detail: detail,
      date: new Date().toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }),
    });
  }

  function makeSku() {
    return 'ST-' + Math.random().toString(36).slice(2, 5).toUpperCase() + '-' + String(Date.now()).slice(-3);
  }

  function exportJson() {
    downloadFile('saniya-tools-inventory.json', JSON.stringify({
      exportedAt: new Date().toISOString(),
      items: state.items,
      history: state.history,
    }, null, 2), 'application/json');
    toast('JSON export ready.');
  }

  function exportCsv() {
    var headers = ['SKU', 'Name', 'Category', 'Supplier', 'Location', 'Quantity', 'Reorder Level', 'Unit Cost', 'Selling Price', 'Stock Value', 'Status', 'Notes'];
    var rows = state.items.map(function (item) {
      return [
        item.id,
        item.name,
        item.category,
        item.supplier,
        item.location,
        item.quantity,
        item.reorder,
        item.unitCost,
        item.sellPrice,
        Number(item.quantity || 0) * Number(item.unitCost || 0),
        getStatus(item),
        item.notes,
      ];
    });
    var csv = [headers].concat(rows).map(function (row) {
      return row.map(function (cell) {
        return '"' + String(cell == null ? '' : cell).replace(/"/g, '""') + '"';
      }).join(',');
    }).join('\n');
    downloadFile('saniya-tools-inventory.csv', csv, 'text/csv');
    toast('CSV export ready.');
  }

  function downloadFile(filename, content, type) {
    var blob = new Blob([content], { type: type });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function importJson(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(reader.result);
        var items = Array.isArray(data) ? data : data.items;
        if (!Array.isArray(items)) {
          throw new Error('Invalid inventory file');
        }
        state.items = items.map(normalizeItem);
        if (Array.isArray(data.history)) {
          state.history = data.history;
        }
        addHistory('Imported inventory data', state.items.length + ' items loaded from JSON');
        persist();
        renderAll();
        toast('Inventory imported.');
      } catch (error) {
        toast('Could not import that JSON file.');
      }
    };
    reader.readAsText(file);
  }

  function normalizeItem(item) {
    return {
      id: String(item.id || makeSku()).trim().toUpperCase(),
      name: String(item.name || 'Unnamed item').trim(),
      category: String(item.category || 'General').trim(),
      supplier: String(item.supplier || 'Saniya Tools').trim(),
      location: String(item.location || '').trim(),
      quantity: Math.max(0, Number(item.quantity || 0)),
      reorder: Math.max(0, Number(item.reorder || 0)),
      unitCost: Math.max(0, Number(item.unitCost || 0)),
      sellPrice: Math.max(0, Number(item.sellPrice || 0)),
      notes: String(item.notes || '').trim(),
    };
  }

  function resetDemo() {
    if (!window.confirm('Reset inventory to the starter Saniya Tools sample data?')) {
      return;
    }
    state.items = seedItems.slice();
    state.history = [];
    persist();
    renderAll();
    toast('Sample inventory restored.');
  }

  function toast(message) {
    var node = document.getElementById('inventoryToast');
    node.textContent = message;
    node.classList.add('is-visible');
    window.clearTimeout(toast.timer);
    toast.timer = window.setTimeout(function () {
      node.classList.remove('is-visible');
    }, 2600);
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  ready(function () {
    renderAll();

    document.getElementById('addItemBtn').addEventListener('click', function () {
      openModal(null);
    });

    document.getElementById('closeModalBtn').addEventListener('click', closeModal);
    document.getElementById('cancelModalBtn').addEventListener('click', closeModal);
    document.getElementById('itemForm').addEventListener('submit', saveItem);

    document.getElementById('itemCategory').addEventListener('change', function (event) {
      document.getElementById('newCategoryWrap').style.display = event.target.value === 'new' ? 'block' : 'none';
    });

    document.getElementById('inventorySearch').addEventListener('input', function (event) {
      state.query = event.target.value;
      renderTable();
    });

    document.getElementById('categoryFilter').addEventListener('change', function (event) {
      state.category = event.target.value;
      renderTable();
    });

    document.getElementById('statusFilter').addEventListener('change', function (event) {
      state.status = event.target.value;
      renderTable();
    });

    document.getElementById('sortFilter').addEventListener('change', function (event) {
      state.sort = event.target.value;
      renderTable();
    });

    document.getElementById('inventoryTableBody').addEventListener('click', function (event) {
      var button = event.target.closest('button[data-action]');
      if (!button) {
        return;
      }
      var action = button.getAttribute('data-action');
      var id = button.getAttribute('data-id');
      if (action === 'edit') {
        openModal(state.items.find(function (item) {
          return item.id === id;
        }));
      } else if (action === 'delete') {
        deleteItem(id);
      } else {
        adjustStock(id, action);
      }
    });

    document.getElementById('exportJsonBtn').addEventListener('click', exportJson);
    document.getElementById('exportCsvBtn').addEventListener('click', exportCsv);
    document.getElementById('resetDemoBtn').addEventListener('click', resetDemo);

    ['tenderName', 'tenderClient', 'tenderRef', 'tenderGst'].forEach(function (id) {
      document.getElementById(id).addEventListener('input', updateTenderMeta);
    });

    document.getElementById('addTenderLineBtn').addEventListener('click', addTenderLine);
    document.getElementById('addBulkTenderBtn').addEventListener('click', function () {
      var text = document.getElementById('bulkTenderText').value;
      var lines = parseTenderText(text);
      if (!lines.length) {
        toast('Add lines like: ST-HWT-001, 4, notes');
        return;
      }
      addTenderLines(lines, 'Bulk manual entry');
      document.getElementById('bulkTenderText').value = '';
    });
    document.getElementById('clearTenderBtn').addEventListener('click', clearTender);
    document.getElementById('commitTenderBtn').addEventListener('click', commitTenderStock);
    document.getElementById('printTenderBtn').addEventListener('click', printTenderReport);
    document.getElementById('uploadTenderPdfBtn').addEventListener('click', function () {
      document.getElementById('tenderPdfFile').click();
    });
    document.getElementById('tenderPdfFile').addEventListener('change', function (event) {
      var file = event.target.files && event.target.files[0];
      if (file) {
        extractPdfText(file);
        event.target.value = '';
      }
    });

    document.getElementById('tenderTableBody').addEventListener('click', function (event) {
      var button = event.target.closest('button[data-tender-remove]');
      if (button) {
        removeTenderLine(button.getAttribute('data-tender-remove'));
      }
    });

    document.getElementById('importJsonBtn').addEventListener('click', function () {
      document.getElementById('importFile').click();
    });

    document.getElementById('importFile').addEventListener('change', function (event) {
      if (event.target.files && event.target.files[0]) {
        importJson(event.target.files[0]);
        event.target.value = '';
      }
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        closeModal();
      }
    });

    document.getElementById('itemModal').addEventListener('click', function (event) {
      if (event.target.id === 'itemModal') {
        closeModal();
      }
    });
  });
}());
