import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { CandidateMolecule, DiscoveryRunResponse } from '../types/discovery';
import { ELEMENT_COLOR, parseAndLayoutSmiles } from '../components/MoleculeSvg';

interface PdfExportParams {
  result: DiscoveryRunResponse;
  selectedCandidate: CandidateMolecule | null;
  weights: {
    binding: number;
    sa: number;
    admet: number;
    patent: number;
  };
  epochs: number;
  batchSize: number;
  temperature: number;
  filterLabel: string;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function drawMoleculeVectorInPdf(
  doc: jsPDF,
  smiles: string,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number
) {
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(boxX, boxY, boxW, boxH, 2, 2, 'FD');

  const graph = parseAndLayoutSmiles(smiles);
  if (graph.atoms.length === 0) {
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text('Invalid SMILES', boxX + boxW / 2, boxY + boxH / 2, { align: 'center' });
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

  const pad = 8;
  const spanX = Math.max(40, maxX - minX);
  const spanY = Math.max(40, maxY - minY);
  const scale = Math.min((boxW - pad * 2) / spanX, (boxH - pad * 2) / spanY);
  const offsetX = boxX + boxW / 2 - ((minX + maxX) / 2) * scale;
  const offsetY = boxY + boxH / 2 - ((minY + maxY) / 2) * scale;

  const tx = (x: number) => offsetX + x * scale;
  const ty = (y: number) => offsetY + y * scale;

  // Aromatic rings inner circles
  for (const ring of graph.rings) {
    const isArom = ring.filter((id) => graph.atoms[id]?.aromatic).length >= ring.length - 1;
    if (!isArom) continue;
    const cx = ring.reduce((acc, id) => acc + graph.atoms[id].x, 0) / ring.length;
    const cy = ring.reduce((acc, id) => acc + graph.atoms[id].y, 0) / ring.length;
    const avgR =
      ring.reduce(
        (acc, id) => acc + Math.hypot(graph.atoms[id].x - cx, graph.atoms[id].y - cy),
        0
      ) / ring.length;
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.25);
    doc.circle(tx(cx), ty(cy), avgR * 0.54 * scale, 'S');
  }

  // Bonds
  doc.setDrawColor(51, 65, 85);
  doc.setLineWidth(0.35);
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
    const nx = (-dy / len) * 0.65;
    const ny = (dx / len) * 0.65;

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

  // Heteroatoms
  doc.setFont('courier', 'bold');
  doc.setFontSize(6.5);
  for (const a of graph.atoms) {
    if (a.element === 'C') continue;
    const px = tx(a.x);
    const py = ty(a.y);
    doc.setFillColor(255, 255, 255);
    doc.circle(px, py, 2.2, 'F');
    const [r, g, b] = hexToRgb(ELEMENT_COLOR[a.element] || '#0F172A');
    doc.setTextColor(r, g, b);
    doc.text(a.element, px, py + 0.9, { align: 'center' });
  }
}

export function exportDiscoveryPdf({
  result,
  selectedCandidate,
  weights,
  epochs,
  batchSize,
  temperature,
  filterLabel,
}: PdfExportParams): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  let y = 14;

  // Header Banner
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text('Generative AI for Chemical Compound Discovery — Discovery Report', margin, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  const timestamp = new Date().toLocaleString();
  doc.text(`Generated: ${timestamp}  |  Backend: ${result.runtime.cheminformatics_backend}`, margin, y + 5.5);

  y += 10;

  // Scientific Disclaimer Box
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 11, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(30, 41, 59);
  doc.text('Research Hypothesis & Safety Disclaimer:', margin + 3, y + 4.5);
  doc.setFont('helvetica', 'normal');
  doc.text(
    'All generated molecular structures, predicted binding affinities, ADMET profiles, and patent scores are computational hypotheses requiring wet-lab experimental validation. Controlled substances and acute toxins are automatically excluded.',
    margin + 3,
    y + 8.5,
    { maxWidth: pageWidth - margin * 2 - 6 }
  );
  y += 15;

  // Target & Parameters + Summary KPIs Side-by-Side
  const halfW = (pageWidth - margin * 2 - 6) / 2;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin + halfW + 6 },
    theme: 'grid',
    headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontSize: 8, fontStyle: 'bold' },
    bodyStyles: { fontSize: 7.5, textColor: [30, 41, 59], cellPadding: 1.8 },
    head: [['Target Protein & RL Policy Configuration', 'Value']],
    body: [
      ['Target Protein', `${result.target.name} (${result.target.chembl_id})`],
      ['Structure / Family', `PDB ${result.target.pdb_id} · UniProt ${result.target.uniprot_id} · ${result.target.protein_family}`],
      ['Binding Pocket Residues', result.target.pocket_residues.join(', ')],
      ['ChEMBL Training Records', `${result.target.training_records_count} curated actives (Patent Lib: ${result.patent_library_size})`],
      [
        'Objective Weights',
        `Binding ${weights.binding.toFixed(2)} | SA ${weights.sa.toFixed(2)} | ADMET ${weights.admet.toFixed(2)} | Patent ${weights.patent.toFixed(2)}`,
      ],
      ['RL Hyperparameters', `Epochs: ${epochs} | Batch Size: ${batchSize} | Temp: ${temperature.toFixed(1)} | View Filter: ${filterLabel}`],
    ],
  });

  const leftEndY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;

  autoTable(doc, {
    startY: y,
    margin: { left: margin + halfW + 6, right: margin },
    theme: 'grid',
    headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontSize: 8, fontStyle: 'bold' },
    bodyStyles: { fontSize: 7.5, textColor: [30, 41, 59], cellPadding: 1.8 },
    head: [['Discovery Summary Metrics', 'Value']],
    body: [
      ['Safe Ranked Hits', `${result.evaluation.safe_ranked_count} / ${result.evaluation.total_sampled} sampled`],
      ['Chemical Validity / Uniqueness', `${(result.evaluation.validity * 100).toFixed(1)}% valid · ${(result.evaluation.uniqueness * 100).toFixed(1)}% unique`],
      ['Top / Mean Composite Reward', `${result.evaluation.objective_stats.composite.max.toFixed(3)} top · ${result.evaluation.objective_stats.composite.mean.toFixed(3)} mean`],
      [
        'Top Hit Binding Affinity',
        result.candidates[0]
          ? `pIC50 ${result.candidates[0].binding.predicted_pic50.toFixed(2)} (Kd ${result.candidates[0].binding.predicted_kd_nm} nM)`
          : 'N/A',
      ],
      ['Patent-Novel Rate / Diversity', `${(result.evaluation.novelty * 100).toFixed(1)}% novel · Int. Div ${result.evaluation.internal_diversity.toFixed(3)}`],
      ['Pareto Front / Safety Excluded', `${result.evaluation.pareto_front_count} Pareto optimal · ${result.safety_exclusions.length} blocked`],
    ],
  });

  const rightEndY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  y = Math.max(leftEndY, rightEndY) + 6;

  // Featured Selected Candidate Deep-Dive (with 2D Vector Structure)
  const spotlight = selectedCandidate || result.candidates[0];
  if (spotlight) {
    if (y > 140) {
      doc.addPage();
      y = 14;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text(
      `Selected Candidate Spotlight: #${spotlight.rank} ${spotlight.compound_id} (${spotlight.scaffold_name || 'De Novo'})`,
      margin,
      y
    );
    y += 3;

    drawMoleculeVectorInPdf(doc, spotlight.smiles, margin, y, 74, 46);

    autoTable(doc, {
      startY: y,
      margin: { left: margin + 78, right: margin },
      theme: 'grid',
      headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontSize: 7.5, fontStyle: 'bold' },
      bodyStyles: { fontSize: 7.2, textColor: [30, 41, 59], cellPadding: 1.5 },
      head: [['Property', 'Measurement', 'Evaluation / Patent & ADMET Detail', 'Value']],
      body: [
        ['Canonical SMILES', spotlight.smiles, 'Composite RL Score', `${spotlight.composite_score.toFixed(4)} (${spotlight.pareto_optimal ? 'Pareto Optimal' : 'Standard'})`],
        ['Formula / MW', `${spotlight.descriptors.formula} · ${spotlight.descriptors.mw} Da`, 'Predicted Binding', `pIC50 ${spotlight.binding.predicted_pic50.toFixed(2)} · Kd ${spotlight.binding.predicted_kd_nm} nM (Score ${spotlight.binding.binding_score.toFixed(3)})`],
        ['cLogP / TPSA / QED', `${spotlight.descriptors.clogp} / ${spotlight.descriptors.tpsa} A2 / ${spotlight.descriptors.qed}`, 'Synthetic Access.', `SA ${spotlight.sa.sa_score}/10 (${spotlight.sa.complexity_class})`],
        ['HBD / HBA / RotBonds', `${spotlight.descriptors.hbd} / ${spotlight.descriptors.hba} / ${spotlight.descriptors.rotatable_bonds}`, 'Lipinski / Veber', `${spotlight.admet.lipinski_pass ? 'Ro5 Pass' : 'Ro5 Fail'} (${spotlight.admet.lipinski_violations} viol.) · ${spotlight.admet.veber_pass ? 'Veber Pass' : 'Veber Fail'}`],
        ['hERG / DILI Risk', `hERG: ${spotlight.admet.herg_risk} (${spotlight.admet.herg_probability}) · DILI: ${spotlight.admet.hepatotoxicity_risk}`, 'Nearest Patent Ref.', `${spotlight.patent.nearest_patent_compound} (${spotlight.patent.nearest_patent_number}) · Tanimoto ${spotlight.patent.max_patent_similarity}`],
        [
          'Structural Alerts',
          spotlight.admet.structural_alerts.length > 0 ? spotlight.admet.structural_alerts.join('; ') : 'None detected',
          'Patent Status',
          `${spotlight.patent.patent_flag} (Novelty ${spotlight.patent.patent_novelty.toFixed(3)})`,
        ],
      ],
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 7;
  }

  // Complete Ranked Candidates Table
  if (y > 165) {
    doc.addPage();
    y = 14;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`Ranked Multi-Objective Candidates (${result.candidates.length} compounds)`, margin, y);

  autoTable(doc, {
    startY: y + 3,
    margin: { left: margin, right: margin },
    theme: 'striped',
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 6.8, fontStyle: 'bold' },
    bodyStyles: { fontSize: 6.4, textColor: [30, 41, 59], cellPadding: 1.4 },
    columnStyles: {
      3: { cellWidth: 48, font: 'courier' },
    },
    head: [
      [
        'Rank',
        'ID',
        'Scaffold',
        'SMILES',
        'Score',
        'Pareto',
        'pIC50',
        'Kd (nM)',
        'SA',
        'ADMET',
        'QED',
        'MW',
        'cLogP',
        'TPSA',
        'Ro5/Veb',
        'hERG/DILI',
        'Patent (Tan.)',
      ],
    ],
    body: result.candidates.map((c) => [
      `#${c.rank}`,
      c.compound_id,
      c.scaffold_name || 'De Novo',
      c.smiles,
      c.composite_score.toFixed(3),
      c.pareto_optimal ? 'Yes' : 'No',
      c.binding.predicted_pic50.toFixed(2),
      String(c.binding.predicted_kd_nm),
      c.sa.sa_score.toFixed(2),
      c.admet.admet_score.toFixed(2),
      c.descriptors.qed.toFixed(2),
      String(c.descriptors.mw),
      String(c.descriptors.clogp),
      String(c.descriptors.tpsa),
      `${c.admet.lipinski_pass ? 'P' : 'F'}/${c.admet.veber_pass ? 'P' : 'F'}`,
      `${c.admet.herg_risk[0]}/${c.admet.hepatotoxicity_risk[0]}`,
      `${c.patent.patent_flag.replace(' Scaffold', '').replace(' Overlap', '')} (${c.patent.max_patent_similarity.toFixed(2)})`,
    ]),
  });

  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 7;

  // Safety & Controlled Substance Exclusion Log
  if (y > 165) {
    doc.addPage();
    y = 14;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`Safety & Controlled Substance Exclusion Log (${result.safety_exclusions.length} blocked)`, margin, y);

  if (result.safety_exclusions.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text('No generated structures triggered controlled substance or acute toxin structural exclusions.', margin, y + 5);
  } else {
    autoTable(doc, {
      startY: y + 3,
      margin: { left: margin, right: margin },
      theme: 'grid',
      headStyles: { fillColor: [153, 27, 27], textColor: [255, 255, 255], fontSize: 7.2, fontStyle: 'bold' },
      bodyStyles: { fontSize: 7, textColor: [30, 41, 59], cellPadding: 1.8 },
      head: [['Matched Hazard Class', 'Category', 'Exclusion Reason', 'Similarity', 'Blocked SMILES']],
      body: result.safety_exclusions.map((ex) => [
        ex.matched_class,
        ex.category,
        ex.reason,
        ex.similarity.toFixed(2),
        ex.smiles,
      ]),
    });
  }

  // Page numbers footer
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Generative AI for Chemical Compound Discovery · Computational Hypothesis Requiring Experimental Validation`,
      margin,
      doc.internal.pageSize.getHeight() - 7
    );
    doc.text(
      `Page ${p} of ${totalPages}`,
      pageWidth - margin,
      doc.internal.pageSize.getHeight() - 7,
      { align: 'right' }
    );
  }

  const filename = `compound_discovery_${result.target.target_id.toLowerCase()}_discovery_report.pdf`;
  doc.save(filename);
}
