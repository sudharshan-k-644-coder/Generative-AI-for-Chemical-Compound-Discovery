import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  CandidateMolecule,
  DiscoveryRunResponse,
  DockedPose,
  RetroRoute,
} from '../types/discovery';
import { ELEMENT_COLOR, parseAndLayoutSmiles } from '../components/MoleculeSvg';

interface FourPillarPdfParams {
  result: DiscoveryRunResponse;
  selectedCandidate: CandidateMolecule;
  weights?: {
    binding: number;
    sa: number;
    admet: number;
    patent: number;
  };
}

// Restrained scientific-journal palette (print-safe, crisp RGB)
const C = {
  ink: [15, 23, 42] as [number, number, number],
  body: [51, 65, 85] as [number, number, number],
  muted: [100, 116, 139] as [number, number, number],
  line: [203, 213, 225] as [number, number, number],
  lineSoft: [226, 232, 240] as [number, number, number],
  paper: [248, 250, 252] as [number, number, number],
  white: [255, 255, 255] as [number, number, number],
  navy: [30, 58, 95] as [number, number, number],
  teal: [15, 118, 110] as [number, number, number],
  amber: [180, 83, 9] as [number, number, number],
  crimson: [153, 27, 27] as [number, number, number],
  slate: [71, 85, 105] as [number, number, number],
};

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function drawPageHeader(
  doc: jsPDF,
  pageW: number,
  margin: number,
  sectionLabel: string,
  title: string,
  targetLabel: string
) {
  doc.setFillColor(...C.navy);
  doc.rect(0, 0, pageW, 2.2, 'F');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...C.muted);
  doc.text(sectionLabel, margin, 11);
  doc.text(targetLabel, pageW - margin, 11, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...C.ink);
  doc.text(title, margin, 18.5);

  doc.setDrawColor(...C.line);
  doc.setLineWidth(0.3);
  doc.line(margin, 21.5, pageW - margin, 21.5);
}

function drawPageFooter(doc: jsPDF, pageW: number, pageH: number, margin: number, pageNum: number, totalPages: number) {
  doc.setDrawColor(...C.lineSoft);
  doc.setLineWidth(0.25);
  doc.line(margin, pageH - 11, pageW - margin, pageH - 11);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...C.muted);
  doc.text('Chemical Compound Discovery — Four-Pillar Technical Dossier', margin, pageH - 6.8);
  doc.text(`Page ${pageNum} of ${totalPages}`, pageW - margin, pageH - 6.8, { align: 'right' });
}

function drawMoleculeVector(
  doc: jsPDF,
  smiles: string,
  x: number,
  y: number,
  w: number,
  h: number
) {
  doc.setFillColor(...C.white);
  doc.setDrawColor(...C.line);
  doc.setLineWidth(0.3);
  doc.rect(x, y, w, h, 'FD');

  const graph = parseAndLayoutSmiles(smiles);
  if (graph.atoms.length === 0) {
    doc.setFontSize(8);
    doc.setTextColor(...C.muted);
    doc.text('Structure unavailable', x + w / 2, y + h / 2, { align: 'center' });
    return;
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const a of graph.atoms) {
    minX = Math.min(minX, a.x);
    maxX = Math.max(maxX, a.x);
    minY = Math.min(minY, a.y);
    maxY = Math.max(maxY, a.y);
  }
  const pad = 7;
  const spanX = Math.max(40, maxX - minX);
  const spanY = Math.max(40, maxY - minY);
  const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanY);
  const ox = x + w / 2 - ((minX + maxX) / 2) * scale;
  const oy = y + h / 2 - ((minY + maxY) / 2) * scale;
  const tx = (px: number) => ox + px * scale;
  const ty = (py: number) => oy + py * scale;

  for (const ring of graph.rings) {
    const isArom = ring.filter((id) => graph.atoms[id]?.aromatic).length >= ring.length - 1;
    if (!isArom) continue;
    const cx = ring.reduce((acc, id) => acc + graph.atoms[id].x, 0) / ring.length;
    const cy = ring.reduce((acc, id) => acc + graph.atoms[id].y, 0) / ring.length;
    const avgR =
      ring.reduce((acc, id) => acc + Math.hypot(graph.atoms[id].x - cx, graph.atoms[id].y - cy), 0) /
      ring.length;
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.2);
    doc.circle(tx(cx), ty(cy), avgR * 0.54 * scale, 'S');
  }

  doc.setDrawColor(51, 65, 85);
  doc.setLineWidth(0.32);
  for (const b of graph.bonds) {
    const a1 = graph.atoms[b.u];
    const a2 = graph.atoms[b.v];
    const x1 = tx(a1.x);
    const y1 = ty(a1.y);
    const x2 = tx(a2.x);
    const y2 = ty(a2.y);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * 0.58;
    const ny = (dx / len) * 0.58;

    if (b.order === 2) {
      doc.line(x1 + nx, y1 + ny, x2 + nx, y2 + ny);
      doc.line(x1 - nx, y1 - ny, x2 - nx, y2 - ny);
    } else if (b.order === 3) {
      doc.line(x1, y1, x2, y2);
      doc.line(x1 + nx * 1.3, y1 + ny * 1.3, x2 + nx * 1.3, y2 + ny * 1.3);
      doc.line(x1 - nx * 1.3, y1 - ny * 1.3, x2 - nx * 1.3, y2 - ny * 1.3);
    } else {
      doc.line(x1, y1, x2, y2);
    }
  }

  doc.setFont('courier', 'bold');
  doc.setFontSize(6.2);
  for (const a of graph.atoms) {
    if (a.element === 'C') continue;
    const px = tx(a.x);
    const py = ty(a.y);
    doc.setFillColor(...C.white);
    doc.circle(px, py, 2, 'F');
    const rgb = hexToRgb(ELEMENT_COLOR[a.element] || '#334155');
    doc.setTextColor(...rgb);
    doc.text(a.element, px, py + 0.85, { align: 'center' });
  }
}

function drawHorizontalComparisonBars(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  rows: Array<{ label: string; value: number; mean: number; color: [number, number, number] }>
) {
  const rowH = 11.5;
  const labelW = 46;
  const barX = x + labelW;
  const barW = w - labelW - 22;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...C.muted);
  doc.text('Score (0.00 - 1.00)  |  Bar = Selected compound   Tick = Run average', barX, y - 2.5);

  rows.forEach((row, idx) => {
    const ry = y + idx * rowH;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...C.ink);
    doc.text(row.label, x, ry + 5.2);

    doc.setFillColor(...C.paper);
    doc.setDrawColor(...C.lineSoft);
    doc.setLineWidth(0.2);
    doc.rect(barX, ry + 1.2, barW, 5.2, 'FD');

    const fillW = Math.max(0.8, Math.min(1, row.value) * barW);
    doc.setFillColor(...row.color);
    doc.rect(barX, ry + 1.2, fillW, 5.2, 'F');

    const meanX = barX + Math.max(0, Math.min(1, row.mean)) * barW;
    doc.setDrawColor(...C.ink);
    doc.setLineWidth(0.45);
    doc.line(meanX, ry + 0.2, meanX, ry + 7.4);

    doc.setFont('courier', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...C.ink);
    doc.text(row.value.toFixed(2), barX + barW + 3, ry + 5.1);
  });
}

function drawPlotFrame(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  title: string,
  xLabel: string,
  yLabel: string
) {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(...C.ink);
  doc.text(title, x, y - 2.5);

  doc.setFillColor(...C.white);
  doc.setDrawColor(...C.line);
  doc.setLineWidth(0.3);
  doc.rect(x, y, w, h, 'FD');

  doc.setDrawColor(...C.lineSoft);
  doc.setLineWidth(0.18);
  for (let i = 1; i < 4; i++) {
    const gx = x + (w * i) / 4;
    const gy = y + (h * i) / 4;
    doc.line(gx, y, gx, y + h);
    doc.line(x, gy, x + w, gy);
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...C.muted);
  doc.text(xLabel, x + w / 2, y + h + 6.5, { align: 'center' });
  doc.text(yLabel, x - 2, y + 3.5, { align: 'right' });
}

function getLastTableY(doc: jsPDF, fallback: number): number {
  const maybe = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable;
  return maybe?.finalY ?? fallback;
}

export function exportFourPillarPdf({ result, selectedCandidate, weights }: FourPillarPdfParams): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 15;
  const contentW = pageW - margin * 2;
  const targetLabel = `${result.target.target_id} · ${result.target.chembl_id} · PDB ${result.target.pdb_id}`;
  const totalPages = 5;

  const selectedPose: DockedPose | undefined =
    result.docking.docked_poses.find((p) => p.compound_id === selectedCandidate.compound_id) ||
    result.docking.docked_poses[0];
  const selectedRoute: RetroRoute | undefined =
    result.retrosynthesis.routes.find((r) => r.compound_id === selectedCandidate.compound_id) ||
    result.retrosynthesis.routes[0];

  // ==================== PAGE 1: EXECUTIVE SUMMARY ====================
  drawPageHeader(doc, pageW, margin, 'Executive Summary', 'Four-Pillar Compound Analysis Report', targetLabel);

  const generatedDate = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...C.body);
  doc.text(`Target Protein: ${result.target.name}`, margin, 29);
  doc.text(
    `UniProt: ${result.target.uniprot_id}   |   Family: ${result.target.protein_family}   |   Generated: ${generatedDate}`,
    margin,
    34
  );

  // Structure + Summary KPI strip
  drawMoleculeVector(doc, selectedCandidate.smiles, margin, 40, 62, 46);

  const metaX = margin + 68;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...C.ink);
  doc.text(`${selectedCandidate.compound_id}  (Rank #${selectedCandidate.rank})`, metaX, 46);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...C.body);
  doc.text(
    `Scaffold: ${selectedCandidate.scaffold_name || 'De Novo'}   |   Formula: ${selectedCandidate.descriptors.formula}   |   MW: ${selectedCandidate.descriptors.mw.toFixed(1)} Da`,
    metaX,
    52
  );

  doc.setFont('courier', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...C.muted);
  const smilesLines = doc.splitTextToSize(`SMILES: ${selectedCandidate.smiles}`, contentW - 68);
  doc.text(smilesLines.slice(0, 2), metaX, 57.5);

  const kpiBoxW = (contentW - 68 - 6) / 4;
  const kpis = [
    { label: 'Overall Score', value: selectedCandidate.composite_score.toFixed(3), color: C.navy },
    { label: 'Binding pIC50', value: selectedCandidate.binding.predicted_pic50.toFixed(2), color: C.navy },
    { label: 'SA Score', value: `${selectedCandidate.sa.sa_score.toFixed(1)}/10`, color: C.teal },
    { label: 'Patent Nov.', value: selectedCandidate.patent.patent_novelty.toFixed(2), color: C.amber },
  ];
  kpis.forEach((k, i) => {
    const kx = metaX + i * (kpiBoxW + 2);
    doc.setFillColor(...C.paper);
    doc.setDrawColor(...C.lineSoft);
    doc.rect(kx, 68, kpiBoxW, 18, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(...C.muted);
    doc.text(k.label, kx + 2.5, 73.5);
    doc.setFont('courier', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...k.color);
    doc.text(k.value, kx + 2.5, 81.5);
  });

  // 4-Pillar comparison bar chart
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...C.ink);
  doc.text('Four-Pillar Profile vs. Discovery Run Average', margin, 98);
  drawHorizontalComparisonBars(doc, margin, 108, contentW, [
    {
      label: '1. Target Binding',
      value: selectedCandidate.binding.binding_score,
      mean: result.evaluation.objective_stats.binding.mean,
      color: C.navy,
    },
    {
      label: '2. Synthetic Access.',
      value: selectedCandidate.sa.sa_normalized,
      mean: result.evaluation.objective_stats.sa.mean,
      color: C.teal,
    },
    {
      label: '3. ADMET Safety',
      value: selectedCandidate.admet.admet_score,
      mean: result.evaluation.objective_stats.admet.mean,
      color: C.slate,
    },
    {
      label: '4. Patent Novelty',
      value: selectedCandidate.patent.patent_novelty,
      mean: result.evaluation.objective_stats.patent.mean,
      color: C.amber,
    },
  ]);

  // Run Overview Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...C.ink);
  doc.text('Dataset & Evaluation Summary', margin, 162);

  autoTable(doc, {
    startY: 165,
    margin: { left: margin, right: margin },
    theme: 'grid',
    headStyles: { fillColor: C.navy, textColor: C.white, fontSize: 8, fontStyle: 'bold' },
    bodyStyles: { fontSize: 8, textColor: C.body },
    head: [['Metric', 'Value', 'Metric', 'Value']],
    body: [
      ['Total Candidates Sampled', String(result.evaluation.total_sampled), 'Safe Ranked Candidates', String(result.evaluation.safe_ranked_count)],
      ['SMILES Validity Rate', `${(result.evaluation.validity * 100).toFixed(1)}%`, 'Uniqueness Rate', `${(result.evaluation.uniqueness * 100).toFixed(1)}%`],
      ['Novelty Rate', `${(result.evaluation.novelty * 100).toFixed(1)}%`, 'Internal Diversity', result.evaluation.internal_diversity.toFixed(3)],
      ['Pareto-Optimal Hits', String(result.evaluation.pareto_front_count), 'Safety Exclusions', String(result.evaluation.safety_excluded_count)],
      ['Training Bioactivity Records', String(result.target.training_records_count), 'Patent Library Size', String(result.patent_library_size)],
      [
        'Objective Weights (B/SA/A/P)',
        weights
          ? `${weights.binding.toFixed(2)} / ${weights.sa.toFixed(2)} / ${weights.admet.toFixed(2)} / ${weights.patent.toFixed(2)}`
          : 'Default run weights',
        'Pocket Residues',
        result.target.pocket_residues.slice(0, 3).join(', '),
      ],
    ],
  });

  // Plain-English Reading Guide
  const guideY = getLastTableY(doc, 220) + 10;
  doc.setFillColor(...C.paper);
  doc.setDrawColor(...C.line);
  doc.rect(margin, guideY, contentW, 38, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...C.ink);
  doc.text('Contents of This Report', margin + 4, guideY + 7);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...C.body);
  const tocLines = [
    'Page 2 — Target Protein Binding: pIC50 vs. docking affinity chart, energy terms, and pocket residue contacts.',
    'Page 3 — Synthetic Accessibility: SA score histogram, retrosynthesis step flowchart, and route yield table.',
    'Page 4 — ADMET Properties: MW vs. cLogP Lipinski window, toxicity risk breakdown, and safety exclusions.',
    'Page 5 — Patent Landscape: Novelty vs. binding quadrant, scaffold proximity bars, and patent comparison table.',
  ];
  tocLines.forEach((line, i) => doc.text(line, margin + 4, guideY + 14 + i * 5.6));

  drawPageFooter(doc, pageW, pageH, margin, 1, totalPages);

  // ==================== PAGE 2: TARGET PROTEIN BINDING ====================
  doc.addPage();
  drawPageHeader(doc, pageW, margin, 'Pillar 1 of 4', 'Target Protein Binding Analysis', targetLabel);

  const bindNote =
    `Higher predicted pIC50 and more negative docking affinity (kcal/mol) indicate stronger predicted interaction with the ${result.target.name} active site (PDB ${result.target.pdb_id}). ${selectedCandidate.compound_id} achieves pIC50 ${selectedCandidate.binding.predicted_pic50.toFixed(2)} (est. Kd ${selectedCandidate.binding.predicted_kd_nm.toFixed(1)} nM) and pocket complementarity ${selectedCandidate.binding.pocket_complementarity.toFixed(2)}.`;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.4);
  doc.setTextColor(...C.body);
  doc.text(doc.splitTextToSize(bindNote, contentW), margin, 28.5);

  // Scatter plot: Binding Score vs Predicted pIC50
  const plotX = margin + 9;
  const plotY = 47;
  const plotW = contentW * 0.49;
  const plotH = 54;
  drawPlotFrame(doc, plotX, plotY, plotW, plotH, 'Binding Score vs. Predicted pIC50 (All Candidates)', 'Predicted pIC50', 'Score');

  const picVals = result.candidates.map((c) => c.binding.predicted_pic50);
  const minPic = Math.max(4, Math.floor(Math.min(...picVals, 5) * 10) / 10 - 0.2);
  const maxPic = Math.ceil(Math.max(...picVals, 8.5) * 10) / 10 + 0.2;

  for (const cand of result.candidates) {
    const cx = plotX + ((cand.binding.predicted_pic50 - minPic) / Math.max(0.5, maxPic - minPic)) * plotW;
    const cy = plotY + plotH - Math.max(0, Math.min(1, cand.binding.binding_score)) * plotH;
    const isSel = cand.compound_id === selectedCandidate.compound_id;
    const dotColor: [number, number, number] = isSel
      ? C.crimson
      : cand.pareto_optimal
      ? C.navy
      : [148, 163, 184];
    doc.setFillColor(...dotColor);
    doc.circle(cx, cy, isSel ? 2 : 1.15, 'F');
  }
  doc.setFontSize(6.8);
  doc.setTextColor(...C.muted);
  doc.text(minPic.toFixed(1), plotX, plotY + plotH + 3.2);
  doc.text(maxPic.toFixed(1), plotX + plotW, plotY + plotH + 3.2, { align: 'right' });
  doc.text('1.0', plotX - 1.5, plotY + 2, { align: 'right' });
  doc.text('0.0', plotX - 1.5, plotY + plotH, { align: 'right' });

  // Energy breakdown chart (right side)
  const ebX = plotX + plotW + 10;
  const ebW = pageW - margin - ebX;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(...C.ink);
  doc.text(
    selectedPose ? `Interaction Energy (${selectedPose.compound_id})` : 'Interaction Energy Breakdown',
    ebX,
    plotY - 2.5
  );
  doc.setFillColor(...C.white);
  doc.setDrawColor(...C.line);
  doc.rect(ebX, plotY, ebW, plotH, 'FD');

  if (selectedPose) {
    const terms = [
      { label: 'H-Bond', val: selectedPose.energy_breakdown.hbond_kcal },
      { label: 'Hydrophobic', val: selectedPose.energy_breakdown.hydrophobic_kcal },
      { label: 'Pi-Stacking', val: selectedPose.energy_breakdown.pi_stacking_kcal },
      { label: 'Torsional', val: selectedPose.energy_breakdown.torsional_penalty_kcal },
      { label: 'Desolvation', val: selectedPose.energy_breakdown.desolvation_kcal },
    ];
    const maxAbs = Math.max(2, ...terms.map((t) => Math.abs(t.val)));
    const zeroX = ebX + ebW * 0.56;
    doc.setDrawColor(...C.line);
    doc.line(zeroX, plotY + 4, zeroX, plotY + plotH - 8);

    terms.forEach((t, i) => {
      const ty = plotY + 8 + i * 8.4;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.3);
      doc.setTextColor(...C.ink);
      doc.text(t.label, ebX + 2.5, ty + 2.5);
      const bw = (Math.abs(t.val) / maxAbs) * (ebW * 0.28);
      if (t.val <= 0) {
        doc.setFillColor(...C.teal);
        doc.rect(zeroX - bw, ty - 0.8, bw, 4.2, 'F');
      } else {
        doc.setFillColor(...C.amber);
        doc.rect(zeroX, ty - 0.8, bw, 4.2, 'F');
      }
      doc.setFont('courier', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(...C.muted);
      doc.text(`${t.val.toFixed(2)}`, ebX + ebW - 2, ty + 2.3, { align: 'right' });
    });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...C.muted);
    doc.text('Favorable (kcal/mol)  <  0  >  Penalty', zeroX, plotY + plotH - 2.5, { align: 'center' });
  } else {
    doc.setFontSize(8);
    doc.setTextColor(...C.muted);
    doc.text('No docked pose available', ebX + ebW / 2, plotY + plotH / 2, { align: 'center' });
  }

  // Top Candidates Binding Table
  autoTable(doc, {
    startY: 116,
    margin: { left: margin, right: margin },
    theme: 'striped',
    headStyles: { fillColor: C.navy, textColor: C.white, fontSize: 7.8 },
    bodyStyles: { fontSize: 7.6, textColor: C.body },
    head: [['Compound', 'Binding Score', 'pIC50', 'Est. Kd (nM)', 'Complementarity', 'Docking (kcal/mol)', 'Nearest Active']],
    body: result.candidates.slice(0, 12).map((c) => {
      const pose = result.docking.docked_poses.find((p) => p.compound_id === c.compound_id);
      return [
        c.compound_id,
        c.binding.binding_score.toFixed(3),
        c.binding.predicted_pic50.toFixed(2),
        c.binding.predicted_kd_nm.toFixed(1),
        c.binding.pocket_complementarity.toFixed(2),
        pose ? pose.docking_affinity_kcal_mol.toFixed(2) : '—',
        c.binding.nearest_active_id,
      ];
    }),
  });

  // Pocket Contact Table for selected pose
  const contactY = getLastTableY(doc, 198) + 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...C.ink);
  doc.text(
    selectedPose
      ? `Active-Site Pocket Contacts — ${selectedPose.compound_id} (${selectedPose.pose_confidence} Confidence, RMSD ${selectedPose.pose_rmsd_a.toFixed(2)} Å)`
      : 'Active-Site Pocket Contacts',
    margin,
    contactY
  );
  if (selectedPose && selectedPose.pocket_contacts.length > 0) {
    autoTable(doc, {
      startY: contactY + 3,
      margin: { left: margin, right: margin },
      theme: 'grid',
      headStyles: { fillColor: C.slate, textColor: C.white, fontSize: 7.6 },
      bodyStyles: { fontSize: 7.6, textColor: C.body },
      head: [['Residue', 'Interaction Type', 'Distance (Å)']],
      body: selectedPose.pocket_contacts.map((ct) => [ct.residue, ct.interaction, ct.distance_a]),
    });
  }

  drawPageFooter(doc, pageW, pageH, margin, 2, totalPages);

  // ==================== PAGE 3: SYNTHETIC ACCESSIBILITY ====================
  doc.addPage();
  drawPageHeader(doc, pageW, margin, 'Pillar 2 of 4', 'Synthetic Accessibility & Retrosynthesis', targetLabel);

  const saNote =
    `Synthetic Accessibility (SA) ranges from 1 (very easy to make in a lab) to 10 (very complex). ${selectedCandidate.compound_id} has an SA score of ${selectedCandidate.sa.sa_score.toFixed(1)}/10 (${selectedCandidate.sa.complexity_class}) with ${selectedCandidate.sa.chiral_centers} chiral center(s).`;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.4);
  doc.setTextColor(...C.body);
  doc.text(doc.splitTextToSize(saNote, contentW), margin, 28.5);

  // SA Score Distribution Bar Chart
  const saBins = result.evaluation.distributions.sa;
  const histX = margin;
  const histY = 47;
  const histW = contentW;
  const histH = 48;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(...C.ink);
  doc.text('Normalized Synthetic Accessibility Score Distribution', histX, histY - 2.5);
  doc.setFillColor(...C.white);
  doc.setDrawColor(...C.line);
  doc.rect(histX, histY, histW, histH, 'FD');

  if (saBins.length > 0) {
    const maxCount = Math.max(1, ...saBins.map((b) => b.count));
    const slotW = (histW - 14) / saBins.length;
    saBins.forEach((b, i) => {
      const bh = (b.count / maxCount) * (histH - 16);
      const bx = histX + 7 + i * slotW + 2;
      const bw = Math.max(4, slotW - 4);
      const by = histY + histH - 9 - bh;
      doc.setFillColor(...C.teal);
      doc.rect(bx, by, bw, bh, 'F');
      doc.setFont('courier', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(...C.ink);
      doc.text(String(b.count), bx + bw / 2, by - 1.5, { align: 'center' });
      doc.setTextColor(...C.muted);
      doc.text(b.bin, bx + bw / 2, histY + histH - 3.5, { align: 'center' });
    });
  }

  // Retrosynthesis Step Diagram
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...C.ink);
  doc.text(
    selectedRoute
      ? `Retrosynthetic Pathway Diagram — ${selectedRoute.compound_id}`
      : 'Retrosynthetic Pathway Diagram',
    margin,
    108
  );

  let afterFlowY = 148;
  if (selectedRoute && !selectedRoute.blocked_by_safety && selectedRoute.steps.length > 0) {
    const steps = selectedRoute.steps.slice(0, 4);
    const arrowGap = 7;
    const stepW = (contentW - arrowGap * (steps.length - 1)) / steps.length;
    const stepH = 33;
    const sy = 113;

    steps.forEach((st, idx) => {
      const sx = margin + idx * (stepW + arrowGap);
      doc.setFillColor(...C.paper);
      doc.setDrawColor(...C.teal);
      doc.setLineWidth(0.35);
      doc.rect(sx, sy, stepW, stepH, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.6);
      doc.setTextColor(...C.teal);
      doc.text(`Step ${st.step}  ·  ${st.estimated_yield_pct}% yield`, sx + 2.5, sy + 5.5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(...C.ink);
      doc.text(doc.splitTextToSize(st.reaction, stepW - 5).slice(0, 2), sx + 2.5, sy + 11.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.6);
      doc.setTextColor(...C.muted);
      doc.text(doc.splitTextToSize(st.conditions, stepW - 5).slice(0, 2), sx + 2.5, sy + 21.5);

      if (idx < steps.length - 1) {
        const ax1 = sx + stepW + 1;
        const ax2 = sx + stepW + arrowGap - 1;
        const ay = sy + stepH / 2;
        doc.setDrawColor(...C.slate);
        doc.setLineWidth(0.45);
        doc.line(ax1, ay, ax2, ay);
        doc.line(ax2 - 1.8, ay - 1.5, ax2, ay);
        doc.line(ax2 - 1.8, ay + 1.5, ax2, ay);
      }
    });
    afterFlowY = sy + stepH + 7;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(...C.body);
    doc.text(
      `Estimated overall yield: ${selectedRoute.overall_yield_pct ?? 0}%   |   Steps: ${selectedRoute.step_count ?? steps.length}   |   Commercial building blocks: ${selectedRoute.commercial_building_blocks ? 'Yes' : 'Check availability'}`,
      margin,
      afterFlowY
    );
    afterFlowY += 6;
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(...C.muted);
    doc.text(
      selectedRoute?.blocked_by_safety
        ? `Route blocked by safety filter: ${selectedRoute.safety_reason || 'Restricted scaffold'}`
        : 'Retrosynthesis route details are available for the top validated candidates below.',
      margin,
      116
    );
    afterFlowY = 124;
  }

  // Table of validated retrosynthesis routes
  autoTable(doc, {
    startY: afterFlowY,
    margin: { left: margin, right: margin },
    theme: 'striped',
    headStyles: { fillColor: C.teal, textColor: C.white, fontSize: 7.6 },
    bodyStyles: { fontSize: 7.5, textColor: C.body },
    head: [['Compound', 'SA (1–10)', 'Complexity', 'Chiral Ctr.', 'Steps', 'Est. Yield %', 'Feasibility', 'Status']],
    body: result.candidates.slice(0, 14).map((c) => {
      const rt = result.retrosynthesis.routes.find((r) => r.compound_id === c.compound_id);
      return [
        c.compound_id,
        c.sa.sa_score.toFixed(1),
        c.sa.complexity_class,
        String(c.sa.chiral_centers),
        rt?.step_count !== undefined ? String(rt.step_count) : '—',
        rt?.overall_yield_pct !== undefined ? `${rt.overall_yield_pct.toFixed(1)}%` : '—',
        rt?.route_feasibility_score !== undefined ? rt.route_feasibility_score.toFixed(2) : '—',
        rt?.blocked_by_safety ? 'Blocked' : rt ? 'Planned' : 'Scored',
      ];
    }),
  });

  drawPageFooter(doc, pageW, pageH, margin, 3, totalPages);

  // ==================== PAGE 4: ADMET PROPERTIES ====================
  doc.addPage();
  drawPageHeader(doc, pageW, margin, 'Pillar 3 of 4', 'ADMET & Safety Risk Assessment', targetLabel);

  const admetNote =
    `Oral bioavailability and toxicity screening evaluate Lipinski Rule of 5 (MW <= 500, cLogP <= 5, HBD <= 5, HBA <= 10), Veber rules (TPSA <= 140 A^2, RotBonds <= 10), hERG cardiotoxicity risk, and hepatotoxicity (DILI) risk.`;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.4);
  doc.setTextColor(...C.body);
  doc.text(doc.splitTextToSize(admetNote, contentW), margin, 28.5);

  // MW vs cLogP Lipinski Scatter Plot
  const mX = margin + 9;
  const mY = 47;
  const mW = contentW * 0.49;
  const mH = 54;
  drawPlotFrame(doc, mX, mY, mW, mH, 'Oral Window: MW vs. cLogP (Dashed = Lipinski Ro5)', 'Molecular Weight (Da)', 'cLogP');

  // Lipinski rectangle MW <= 500, cLogP <= 5 over ranges MW [200..620], cLogP [0..6.5]
  const mwMin = 200;
  const mwMax = 620;
  const lpMin = 0;
  const lpMax = 6.5;
  const rx2 = mX + ((500 - mwMin) / (mwMax - mwMin)) * mW;
  const ry1 = mY + mH - ((5 - lpMin) / (lpMax - lpMin)) * mH;
  doc.setDrawColor(...C.teal);
  doc.setLineWidth(0.35);
  doc.setLineDashPattern([1.5, 1.5], 0);
  doc.line(rx2, ry1, rx2, mY + mH);
  doc.line(mX, ry1, rx2, ry1);
  doc.setLineDashPattern([], 0);

  for (const cand of result.candidates) {
    const px = mX + Math.max(0, Math.min(1, (cand.descriptors.mw - mwMin) / (mwMax - mwMin))) * mW;
    const py = mY + mH - Math.max(0, Math.min(1, (cand.descriptors.clogp - lpMin) / (lpMax - lpMin))) * mH;
    const isSel = cand.compound_id === selectedCandidate.compound_id;
    doc.setFillColor(...(isSel ? C.crimson : cand.admet.lipinski_pass ? C.teal : C.amber));
    doc.circle(px, py, isSel ? 2 : 1.15, 'F');
  }
  doc.setFontSize(6.6);
  doc.setTextColor(...C.muted);
  doc.text('200', mX, mY + mH + 3.2);
  doc.text('500', rx2, mY + mH + 3.2, { align: 'center' });
  doc.text('620', mX + mW, mY + mH + 3.2, { align: 'right' });
  doc.text('6.5', mX - 1.5, mY + 2, { align: 'right' });
  doc.text('0.0', mX - 1.5, mY + mH, { align: 'right' });

  // Safety Risk Stacked Bars (Right)
  const rX = mX + mW + 10;
  const rW = pageW - margin - rX;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(...C.ink);
  doc.text('Risk Profile Across Ranked Set', rX, mY - 2.5);
  doc.setFillColor(...C.white);
  doc.setDrawColor(...C.line);
  doc.rect(rX, mY, rW, mH, 'FD');

  const n = Math.max(1, result.candidates.length);
  const countRisk = (getter: (c: CandidateMolecule) => 'Low' | 'Moderate' | 'High') => ({
    low: result.candidates.filter((c) => getter(c) === 'Low').length,
    mod: result.candidates.filter((c) => getter(c) === 'Moderate').length,
    high: result.candidates.filter((c) => getter(c) === 'High').length,
  });
  const herg = countRisk((c) => c.admet.herg_risk);
  const dili = countRisk((c) => c.admet.hepatotoxicity_risk);
  const ro5Pass = result.candidates.filter((c) => c.admet.lipinski_pass).length;
  const veberPass = result.candidates.filter((c) => c.admet.veber_pass).length;

  const stackRows = [
    { label: 'hERG Cardiotoxicity', segs: [{ v: herg.low, c: C.teal }, { v: herg.mod, c: C.amber }, { v: herg.high, c: C.crimson }], note: `${herg.low} Low · ${herg.mod} Mod · ${herg.high} High` },
    { label: 'Hepatotoxicity (DILI)', segs: [{ v: dili.low, c: C.teal }, { v: dili.mod, c: C.amber }, { v: dili.high, c: C.crimson }], note: `${dili.low} Low · ${dili.mod} Mod · ${dili.high} High` },
    { label: 'Lipinski Ro5 Pass', segs: [{ v: ro5Pass, c: C.navy }, { v: n - ro5Pass, c: C.line }], note: `${ro5Pass}/${result.candidates.length} pass` },
    { label: 'Veber Oral Pass', segs: [{ v: veberPass, c: C.navy }, { v: n - veberPass, c: C.line }], note: `${veberPass}/${result.candidates.length} pass` },
  ];
  stackRows.forEach((sr, i) => {
    const sy = mY + 7 + i * 11.2;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.1);
    doc.setTextColor(...C.ink);
    doc.text(sr.label, rX + 3, sy);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...C.muted);
    doc.text(sr.note, rX + rW - 3, sy, { align: 'right' });

    let cursor = rX + 3;
    const fullW = rW - 6;
    sr.segs.forEach((seg) => {
      const sw = (seg.v / n) * fullW;
      if (sw > 0) {
        doc.setFillColor(...seg.c);
        doc.rect(cursor, sy + 1.8, sw, 4.2, 'F');
        cursor += sw;
      }
    });
  });

  // ADMET Table
  autoTable(doc, {
    startY: 114,
    margin: { left: margin, right: margin },
    theme: 'striped',
    headStyles: { fillColor: C.slate, textColor: C.white, fontSize: 7.4 },
    bodyStyles: { fontSize: 7.2, textColor: C.body },
    head: [['Compound', 'MW', 'cLogP', 'TPSA', 'QED', 'Ro5', 'Veber', 'hERG', 'DILI', 'ADMET']],
    body: result.candidates.slice(0, 14).map((c) => [
      c.compound_id,
      c.descriptors.mw.toFixed(1),
      c.descriptors.clogp.toFixed(2),
      c.descriptors.tpsa.toFixed(1),
      c.descriptors.qed.toFixed(2),
      c.admet.lipinski_pass ? 'Pass' : `Fail (${c.admet.lipinski_violations})`,
      c.admet.veber_pass ? 'Pass' : 'Fail',
      c.admet.herg_risk,
      c.admet.hepatotoxicity_risk,
      c.admet.admet_score.toFixed(2),
    ]),
  });

  // Safety Exclusions
  const exY = getLastTableY(doc, 210) + 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...C.ink);
  doc.text(`Safety & Controlled Substance Exclusions (${result.safety_exclusions.length})`, margin, exY);
  if (result.safety_exclusions.length > 0) {
    autoTable(doc, {
      startY: exY + 3,
      margin: { left: margin, right: margin },
      theme: 'grid',
      headStyles: { fillColor: C.crimson, textColor: C.white, fontSize: 7.4 },
      bodyStyles: { fontSize: 7.2, textColor: C.body },
      head: [['Matched Class', 'Category', 'Reason', 'Sim.']],
      body: result.safety_exclusions.slice(0, 6).map((ex) => [
        ex.matched_class,
        ex.category,
        ex.reason,
        ex.similarity.toFixed(2),
      ]),
    });
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...C.muted);
    doc.text('No generated scaffolds triggered controlled substance or acute toxin exclusions in this run.', margin, exY + 6);
  }

  drawPageFooter(doc, pageW, pageH, margin, 4, totalPages);

  // ==================== PAGE 5: PATENT LANDSCAPE ====================
  doc.addPage();
  drawPageHeader(doc, pageW, margin, 'Pillar 4 of 4', 'Patent Landscape Considerations', targetLabel);

  const patNote =
    `Freedom-to-operate screening compares every candidate against ${result.patent_library_size} reference patented scaffolds using fingerprint Tanimoto similarity. Lower similarity (< 0.55) indicates stronger chemical novelty and reduced overlap risk.`;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.4);
  doc.setTextColor(...C.body);
  doc.text(doc.splitTextToSize(patNote, contentW), margin, 28.5);

  // Patent Similarity vs Binding Quadrant Plot
  const pX = margin + 9;
  const pY = 47;
  const pW = contentW * 0.49;
  const pH = 54;
  drawPlotFrame(doc, pX, pY, pW, pH, 'Patent Similarity vs. Binding Score', 'Max Patent Tanimoto Similarity', 'Binding');

  // FTO caution line at x = 0.55
  const cutX = pX + 0.55 * pW;
  doc.setDrawColor(...C.amber);
  doc.setLineDashPattern([1.5, 1.5], 0);
  doc.setLineWidth(0.35);
  doc.line(cutX, pY, cutX, pY + pH);
  doc.setLineDashPattern([], 0);
  doc.setFontSize(6.2);
  doc.setTextColor(...C.teal);
  doc.text('Novel zone', pX + 2.5, pY + 4.5);
  doc.setTextColor(...C.crimson);
  doc.text('Higher overlap', cutX + 2, pY + 4.5);

  for (const cand of result.candidates) {
    const px = pX + Math.max(0, Math.min(1, cand.patent.max_patent_similarity)) * pW;
    const py = pY + pH - Math.max(0, Math.min(1, cand.binding.binding_score)) * pH;
    const isSel = cand.compound_id === selectedCandidate.compound_id;
    const color = isSel
      ? C.crimson
      : cand.patent.patent_flag === 'Novel Scaffold'
      ? C.teal
      : cand.patent.patent_flag === 'Moderate Scaffold Proximity'
      ? C.amber
      : C.crimson;
    doc.setFillColor(...color);
    doc.circle(px, py, isSel ? 2 : 1.15, 'F');
  }
  doc.setFontSize(6.6);
  doc.setTextColor(...C.muted);
  doc.text('0.0', pX, pY + pH + 3.2);
  doc.text('0.55', cutX, pY + pH + 3.2, { align: 'center' });
  doc.text('1.0', pX + pW, pY + pH + 3.2, { align: 'right' });
  doc.text('1.0', pX - 1.5, pY + 2, { align: 'right' });
  doc.text('0.0', pX - 1.5, pY + pH, { align: 'right' });

  // Scaffold Proximity Bars (Right)
  const bX = pX + pW + 10;
  const bW = pageW - margin - bX;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(...C.ink);
  doc.text('Scaffold Novelty Classification', bX, pY - 2.5);
  doc.setFillColor(...C.white);
  doc.setDrawColor(...C.line);
  doc.rect(bX, pY, bW, pH, 'FD');

  const novelCnt = result.candidates.filter((c) => c.patent.patent_flag === 'Novel Scaffold').length;
  const modCnt = result.candidates.filter((c) => c.patent.patent_flag === 'Moderate Scaffold Proximity').length;
  const highCnt = result.candidates.filter((c) => c.patent.patent_flag === 'High Patent Overlap').length;
  const patGroups = [
    { label: 'Novel Scaffold', count: novelCnt, color: C.teal },
    { label: 'Moderate Proximity', count: modCnt, color: C.amber },
    { label: 'High Patent Overlap', count: highCnt, color: C.crimson },
  ];
  patGroups.forEach((g, idx) => {
    const gy = pY + 11 + idx * 14;
    const pct = ((g.count / n) * 100).toFixed(1);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(...C.ink);
    doc.text(g.label, bX + 3, gy);
    doc.setFont('courier', 'normal');
    doc.text(`${g.count} (${pct}%)`, bX + bW - 3, gy, { align: 'right' });
    doc.setFillColor(...C.paper);
    doc.rect(bX + 3, gy + 2, bW - 6, 4.8, 'F');
    doc.setFillColor(...g.color);
    doc.rect(bX + 3, gy + 2, (g.count / n) * (bW - 6), 4.8, 'F');
  });

  // Patent Table
  autoTable(doc, {
    startY: 114,
    margin: { left: margin, right: margin },
    theme: 'striped',
    headStyles: { fillColor: C.amber, textColor: C.white, fontSize: 7.3 },
    bodyStyles: { fontSize: 7.1, textColor: C.body },
    head: [['Compound', 'Novelty', 'Tanimoto', 'Nearest Drug', 'Patent No.', 'Assignee', 'Status', 'Flag']],
    body: result.candidates.slice(0, 14).map((c) => [
      c.compound_id,
      c.patent.patent_novelty.toFixed(2),
      c.patent.max_patent_similarity.toFixed(2),
      c.patent.nearest_patent_compound,
      c.patent.nearest_patent_number,
      c.patent.nearest_patent_assignee,
      c.patent.nearest_patent_status,
      c.patent.patent_flag,
    ]),
  });

  // Methodology & Transparency Note
  const noteY = Math.min(pageH - 42, getLastTableY(doc, 215) + 10);
  doc.setFillColor(...C.paper);
  doc.setDrawColor(...C.line);
  doc.rect(margin, noteY, contentW, 25, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...C.ink);
  doc.text('Methodology & Verification Note', margin + 3.5, noteY + 5.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.1);
  doc.setTextColor(...C.body);
  const disclaimer =
    'All values, charts, and pathway diagrams in this PDF are computed directly from the active discovery run inside this application. ' +
    `Docking mode: ${result.docking.engine_mode}. Retrosynthesis mode: ${result.retrosynthesis.engine_mode}. ` +
    'Patent screening compares against an internal reference library and does not constitute formal legal freedom-to-operate advice; verify top candidates against live USPTO/EPO/WIPO filings and experimental assays.';
  doc.text(doc.splitTextToSize(disclaimer, contentW - 7), margin + 3.5, noteY + 10.5);

  drawPageFooter(doc, pageW, pageH, margin, 5, totalPages);

  const safeTarget = result.target.target_id.replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeComp = selectedCandidate.compound_id.replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`Four_Pillar_Report_${safeTarget}_${safeComp}.pdf`);
}
