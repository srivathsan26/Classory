import crypto from 'node:crypto';
import { and, asc, desc, eq, inArray, or } from 'drizzle-orm';
import { db } from '../src/db/index.ts';
import {
  clayMessages,
  codingProblems,
  codingSubmissions,
  competitiveAdoptedTracks,
  competitiveAssessments,
  competitiveNotes,
  competitiveQuestions,
  courseProgress,
  courses,
  driveFiles,
  driveFolders,
  examAttempts,
  gamificationStats,
  groupLibraryAssets,
  practiceCompletions,
  proctoringAttempts,
  questions,
  schoolGroups,
  studentTransfers,
  tenants,
  tests,
  users,
} from '../src/db/schema.ts';
import {
  evaluateCodingOutputCases,
  mergeTransferredStudentHistory,
  summarizeBatchWeakAreas,
} from '../src/shared/scoring.ts';
import {
  getDriveStorageBackendLabel,
  signDriveUrl,
  signProctorSnapshotUrl,
  verifySignedDriveUrl,
} from './storage.ts';
import type {
  CodeLanguage,
  CodingProblem,
  CodingSubmissionResult,
  CodingTestCase,
  CompetitiveAssessment,
  CompetitiveBatchReport,
  CompetitiveNote,
  CompetitiveOverviewData,
  CompetitiveQuestion,
  CompetitiveTrackId,
  DifficultyLevel,
  DriveFileItem,
  DriveFolder,
  DriveScope,
  GroupBranchMetrics,
  GroupLibraryAsset,
  GroupOverviewData,
  ProctorEvent,
  ProctoringAttemptRecord,
  ProctoringSnapshot,
  StudentTransferRecord,
  TenantBranding,
  UserProfile,
} from '../src/shared/types.ts';

export { signDriveUrl, verifySignedDriveUrl };

export function buildSampleCompetitiveBank(): {
  notes: Omit<CompetitiveNote, 'isSample'>[];
  questions: Omit<CompetitiveQuestion, 'isSample'>[];
} {
  const chapters: Array<{
    track: CompetitiveTrackId;
    subject: string;
    chapter: string;
    ncertMapping: string;
    summary: string;
    content: string;
    sampleTopics: Array<{ stem: string; opts: string[]; ans: string; sol: string; year: string; diff: DifficultyLevel }>;
  }> = [
    {
      track: 'NEET',
      subject: 'Physics',
      chapter: 'Rotation',
      ncertMapping: 'NCERT Class 11 Ch. 6 · System of Particles & Rotational Motion',
      summary: 'Torque, moment of inertia, parallel & perpendicular axis theorems, and rolling without slipping.',
      content:
        'Moment of inertia I = sum(m_i r_i^2). Torque tau = I * alpha. Angular momentum L = I * omega is conserved when net external torque is zero. For rolling without slipping on an incline, a = g sin(theta) / (1 + I/(mR^2)).',
      sampleTopics: [
        { stem: 'What is the SI unit of moment of inertia?', opts: ['kg·m²', 'kg·m/s', 'N·m', 'kg/m²'], ans: 'kg·m²', sol: 'I = sum(m r^2), so units are mass (kg) times length squared (m^2).', year: 'NEET 2022', diff: 'easy' },
        { stem: 'The moment of inertia of a thin uniform ring of mass M and radius R about its central axis perpendicular to its plane is:', opts: ['MR²', '½MR²', '⅖MR²', '⅔MR²'], ans: 'MR²', sol: 'Every mass element is at distance R from the central axis, giving I = MR².', year: 'NEET 2023', diff: 'easy' },
        { stem: 'If external torque on a rotating system is zero, which quantity remains conserved?', opts: ['Angular momentum', 'Linear force', 'Rotational kinetic energy', 'Torque'], ans: 'Angular momentum', sol: 'tau_ext = dL/dt = 0 implies L = constant.', year: 'NEET 2021', diff: 'easy' },
        { stem: 'A solid sphere and a hollow sphere of same mass M and radius R roll down an incline without slipping. Which reaches the bottom first?', opts: ['Solid sphere', 'Hollow sphere', 'Both together', 'Depends on mass only'], ans: 'Solid sphere', sol: 'Solid sphere has smaller I/(MR^2) = 2/5 vs 2/3, so larger acceleration.', year: 'NEET 2024', diff: 'medium' },
        { stem: 'Torque acting on a body with position vector r = 2i + 3j and force F = 4j is:', opts: ['8k', '12k', '6i', '-8k'], ans: '8k', sol: 'tau = r x F = (2i + 3j) x (4j) = 8(i x j) = 8k.', year: 'NEET 2020', diff: 'medium' },
        { stem: 'Moment of inertia of a solid cylinder about its geometric axis is:', opts: ['½MR²', 'MR²', '¼MR²', '⅖MR²'], ans: '½MR²', sol: 'A solid cylinder has the same radial mass distribution as a uniform disc: ½MR².', year: 'NCERT Exemplar', diff: 'easy' },
        { stem: 'When an ice skater pulls her arms inward, her angular speed increases because:', opts: ['Moment of inertia decreases while L stays constant', 'External torque increases', 'Mass increases', 'Gravity disappears'], ans: 'Moment of inertia decreases while L stays constant', sol: 'From L = I * omega = constant, decreasing I increases omega.', year: 'NEET 2019', diff: 'medium' },
        { stem: 'Radius of gyration k of a uniform solid sphere of radius R about a diameter is:', opts: ['R sqrt(2/5)', 'R sqrt(1/2)', 'R', 'R sqrt(2/3)'], ans: 'R sqrt(2/5)', sol: 'Mk² = (2/5)MR², hence k = R sqrt(2/5).', year: 'NEET 2023', diff: 'medium' },
        { stem: 'According to perpendicular axis theorem for a planar lamina in xy-plane:', opts: ['Iz = Ix + Iy', 'Iz = Ix - Iy', 'Ix = Iy + Iz', 'Iz = 2Ix'], ans: 'Iz = Ix + Iy', sol: 'For a flat lamina in xy-plane, Iz perpendicular equals sum of Ix and Iy.', year: 'NEET 2021', diff: 'easy' },
        { stem: 'Rotational kinetic energy of a body rotating with angular speed omega and moment of inertia I is:', opts: ['½Iω²', 'Iω', '½I²ω', '2Iω²'], ans: '½Iω²', sol: 'Analogue of ½mv² in rotational motion is ½Iω².', year: 'NEET 2020', diff: 'easy' },
      ],
    },
    {
      track: 'NEET',
      subject: 'Physics',
      chapter: 'Thermodynamics',
      ncertMapping: 'NCERT Class 11 Ch. 11 · Thermodynamics',
      summary: 'First law of thermodynamics, isothermal vs adiabatic processes, Cp - Cv = R, and Carnot efficiency.',
      content:
        'First law: dQ = dU + dW. In an isothermal process (T constant) for an ideal gas, dU = 0 so dQ = dW = nRT ln(V2/V1). In an adiabatic process, dQ = 0 and PV^gamma = constant. Carnot efficiency eta = 1 - T_cold / T_hot (in Kelvin).',
      sampleTopics: [
        { stem: 'Which thermodynamic quantity remains constant in an isothermal expansion of an ideal gas?', opts: ['Internal energy U', 'Pressure P', 'Volume V', 'Entropy S'], ans: 'Internal energy U', sol: 'For an ideal gas, U depends only on temperature T.', year: 'NEET 2023', diff: 'easy' },
        { stem: 'Mayer’s relation connecting molar specific heats Cp and Cv of an ideal gas is:', opts: ['Cp - Cv = R', 'Cp + Cv = R', 'Cp / Cv = R', 'Cv - Cp = R'], ans: 'Cp - Cv = R', sol: 'At constant pressure extra work R per mole per K is needed for expansion.', year: 'NEET 2022', diff: 'easy' },
        { stem: 'Efficiency of a Carnot engine working between 600 K and 300 K is:', opts: ['50%', '25%', '75%', '100%'], ans: '50%', sol: 'eta = 1 - 300/600 = 0.5 = 50%.', year: 'NEET 2024', diff: 'medium' },
        { stem: 'In an adiabatic process, which heat exchange occurs with surroundings?', opts: ['Zero (dQ = 0)', 'Maximum heat absorbed', 'Constant heat flux', 'Only latent heat'], ans: 'Zero (dQ = 0)', sol: 'Adiabatic walls prevent heat flow: dQ = 0.', year: 'NEET 2021', diff: 'easy' },
        { stem: 'First law of thermodynamics is a statement of conservation of:', opts: ['Energy', 'Momentum', 'Charge', 'Angular momentum'], ans: 'Energy', sol: 'dQ = dU + dW directly expresses conservation of energy.', year: 'NEET 2020', diff: 'easy' },
        { stem: 'For an isochoric process (constant volume), work done dW equals:', opts: ['0', 'P dV', 'nRT', 'Cp dT'], ans: '0', sol: 'With dV = 0, mechanical work W = integral(P dV) = 0.', year: 'NEET 2022', diff: 'easy' },
        { stem: 'Ratio gamma = Cp / Cv for a monoatomic ideal gas is:', opts: ['5/3', '7/5', '4/3', '3/2'], ans: '5/3', sol: 'f = 3 -> Cv = 3R/2, Cp = 5R/2, so gamma = 5/3.', year: 'NEET 2023', diff: 'medium' },
        { stem: 'Work done by 1 mole of ideal gas expanding isothermally at 300 K from V to 2V is:', opts: ['RT ln 2', '2RT', '0', 'RT/2'], ans: 'RT ln 2', sol: 'W = nRT ln(V2/V1) = RT ln 2.', year: 'NEET 2019', diff: 'medium' },
        { stem: 'In a cyclic process, net change in internal energy delta U is:', opts: ['Zero', 'Equal to Q', 'Negative', 'Infinite'], ans: 'Zero', sol: 'Internal energy is a state function, returning to its initial value.', year: 'NCERT Exemplar', diff: 'easy' },
        { stem: 'Which law forbids a heat engine with 100% thermal efficiency operating between two finite reservoirs?', opts: ['Second law (Kelvin-Planck)', 'Zeroth law', 'Boyle’s law', 'Charles’ law'], ans: 'Second law (Kelvin-Planck)', sol: 'Kelvin-Planck statement rules out 100% conversion of heat into cyclic work.', year: 'NEET 2021', diff: 'medium' },
      ],
    },
    {
      track: 'NEET',
      subject: 'Chemistry',
      chapter: 'Chemical Bonding',
      ncertMapping: 'NCERT Class 11 Ch. 4 · Chemical Bonding & Molecular Structure',
      summary: 'VSEPR geometries, hybridisation (sp, sp2, sp3), hydrogen bonding, and Molecular Orbital bond order.',
      content:
        'VSEPR theory predicts shapes from electron pair repulsions (lp-lp > lp-bp > bp-bp). CH4 is sp3 tetrahedral (109.5°), NH3 is trigonal pyramidal (107°), H2O is bent (104.5°). Bond order = ½(Nb - Na).',
      sampleTopics: [
        { stem: 'What is the hybridisation and geometry of CH4?', opts: ['sp3, tetrahedral', 'sp2, trigonal planar', 'sp, linear', 'dsp2, square planar'], ans: 'sp3, tetrahedral', sol: 'Carbon forms 4 sigma bonds with no lone pairs -> sp3 tetrahedral.', year: 'NEET 2023', diff: 'easy' },
        { stem: 'According to MOT, what is the bond order of N2 molecule?', opts: ['3', '2', '2.5', '1'], ans: '3', sol: 'N2 has 10 bonding and 4 antibonding electrons: (10-4)/2 = 3.', year: 'NEET 2022', diff: 'easy' },
        { stem: 'Which molecule exhibits paramagnetic behaviour due to unpaired pi* electrons?', opts: ['O2', 'N2', 'F2', 'CO'], ans: 'O2', sol: 'O2 has two unpaired electrons in degenerate pi*2p orbitals.', year: 'NEET 2024', diff: 'medium' },
        { stem: 'Bond angle order among CH4, NH3, and H2O is:', opts: ['CH4 > NH3 > H2O', 'H2O > NH3 > CH4', 'NH3 > CH4 > H2O', 'All equal'], ans: 'CH4 > NH3 > H2O', sol: 'More lone pairs cause greater repulsion: 109.5° > 107° > 104.5°.', year: 'NEET 2021', diff: 'medium' },
        { stem: 'Shape of SF6 molecule according to VSEPR theory is:', opts: ['Octahedral', 'Tetrahedral', 'Trigonal bipyramidal', 'Square pyramidal'], ans: 'Octahedral', sol: '6 bond pairs and 0 lone pairs (sp3d2) give octahedral geometry.', year: 'NEET 2020', diff: 'easy' },
        { stem: 'Which compound has zero dipole moment?', opts: ['BF3', 'NH3', 'H2O', 'HF'], ans: 'BF3', sol: 'Symmetrical trigonal planar geometry cancels individual B-F bond dipoles.', year: 'NEET 2023', diff: 'medium' },
        { stem: 'Type of hydrogen bond present in o-nitrophenol is:', opts: ['Intramolecular H-bond', 'Intermolecular H-bond', 'Metallic bond', 'Coordinate bond'], ans: 'Intramolecular H-bond', sol: 'Ortho -OH and -NO2 groups form a 6-membered ring H-bond within the same molecule.', year: 'NEET 2022', diff: 'medium' },
        { stem: 'Hybridisation of central carbon in CO2 is:', opts: ['sp', 'sp2', 'sp3', 'sp3d'], ans: 'sp', sol: 'Two sigma bonds around C with 180° linear geometry -> sp.', year: 'NCERT Exemplar', diff: 'easy' },
        { stem: 'How many sigma and pi bonds are in ethene (C2H4)?', opts: ['5 sigma, 1 pi', '4 sigma, 2 pi', '6 sigma, 0 pi', '3 sigma, 2 pi'], ans: '5 sigma, 1 pi', sol: 'Four C-H sigma + one C-C sigma + one C=C pi bond.', year: 'NEET 2020', diff: 'easy' },
        { stem: 'Which species does NOT exist according to Molecular Orbital Theory?', opts: ['He2', 'H2', 'Li2', 'B2'], ans: 'He2', sol: 'He2 has bond order (2-2)/2 = 0, so it is unstable.', year: 'NEET 2019', diff: 'easy' },
      ],
    },
    {
      track: 'NEET',
      subject: 'Chemistry',
      chapter: 'Equilibrium',
      ncertMapping: 'NCERT Class 11 Ch. 6 · Chemical & Ionic Equilibrium',
      summary: 'Kp = Kc(RT)^dn, Le Chatelier principle, pH scale, Ostwald dilution, and buffer solutions.',
      content:
        'At equilibrium, forward rate equals reverse rate. Kp = Kc(RT)^(delta n_g). Adding catalyst speeds both rates equally without shifting equilibrium. Buffer resists pH change; Henderson-Hasselbalch: pH = pKa + log([Salt]/[Acid]).',
      sampleTopics: [
        { stem: 'Relation between Kp and Kc for gas reactions is:', opts: ['Kp = Kc(RT)^Δn', 'Kp = Kc/(RT)^Δn', 'Kc = Kp(RT)^Δn', 'Kp = Kc always'], ans: 'Kp = Kc(RT)^Δn', sol: 'Δn = moles of gaseous products minus gaseous reactants.', year: 'NEET 2023', diff: 'easy' },
        { stem: 'For N2 + 3H2 <-> 2NH3 (exothermic), high ammonia yield is favoured by:', opts: ['High pressure and low temperature', 'Low pressure and high temperature', 'Adding inert gas at constant V', 'Removing H2'], ans: 'High pressure and low temperature', sol: 'Fewer gas moles on product side (4 -> 2) and exothermic forward shift.', year: 'NEET 2024', diff: 'medium' },
        { stem: 'What is the pH of a 0.001 M HCl solution at 298 K?', opts: ['3', '1', '11', '7'], ans: '3', sol: '[H+] = 10^-3 M, so pH = -log(10^-3) = 3.', year: 'NEET 2022', diff: 'easy' },
        { stem: 'According to Bronsted-Lowry concept, conjugate base of H2SO4 is:', opts: ['HSO4⁻', 'SO4²⁻', 'H3SO4⁺', 'OH⁻'], ans: 'HSO4⁻', sol: 'Removing one proton H+ from H2SO4 yields HSO4⁻.', year: 'NEET 2021', diff: 'easy' },
        { stem: 'Addition of a catalyst to an equilibrium mixture:', opts: ['Helps reach equilibrium faster without shifting Kc', 'Increases Kc', 'Decreases Kc', 'Shifts reaction backward'], ans: 'Helps reach equilibrium faster without shifting Kc', sol: 'Catalyst lowers activation energy equally for forward and reverse steps.', year: 'NEET 2020', diff: 'easy' },
        { stem: 'At 298 K, ionic product of pure water Kw equals:', opts: ['1 × 10⁻¹⁴', '1 × 10⁻⁷', '14', '7'], ans: '1 × 10⁻¹⁴', sol: '[H+][OH-] = 10^-7 * 10^-7 = 10^-14 at 25°C.', year: 'NCERT Exemplar', diff: 'easy' },
        { stem: 'Which pair forms an acidic buffer solution?', opts: ['CH3COOH + CH3COONa', 'HCl + NaCl', 'NH4OH + NaOH', 'NaOH + NaCl'], ans: 'CH3COOH + CH3COONa', sol: 'Weak acid with its salt of a strong base forms an acidic buffer.', year: 'NEET 2023', diff: 'medium' },
        { stem: 'Solubility product Ksp of AgCl (solubility s mol/L) is:', opts: ['s²', '4s³', 's', '27s⁴'], ans: 's²', sol: 'AgCl -> Ag+ + Cl-, giving Ksp = s * s = s².', year: 'NEET 2022', diff: 'easy' },
        { stem: 'A Lewis acid is a substance that can:', opts: ['Accept an electron pair', 'Donate a proton', 'Donate an electron pair', 'Release OH- ions'], ans: 'Accept an electron pair', sol: 'By Lewis definition, electron-pair acceptors like BF3 are Lewis acids.', year: 'NEET 2019', diff: 'easy' },
        { stem: 'If reaction quotient Q < Kc, the reaction proceeds in which direction?', opts: ['Forward direction', 'Reverse direction', 'Already at equilibrium', 'Stops completely'], ans: 'Forward direction', sol: 'Reactants convert to products until Q rises to equal Kc.', year: 'NEET 2021', diff: 'medium' },
      ],
    },
    {
      track: 'NEET',
      subject: 'Biology',
      chapter: 'Plant kingdom',
      ncertMapping: 'NCERT Class 11 Ch. 3 · Plant Kingdom',
      summary: 'Algae classes (Chlorophyceae, Phaeophyceae, Rhodophyceae), Bryophytes, Pteridophytes, Gymnosperms & Angiosperms.',
      content:
        'Algae are chlorophyll-bearing autotrophs; Rhodophyceae store floridean starch and lack flagellated stages. Bryophytes are amphibians of the plant kingdom with dominant gametophyte. Gymnosperms bear naked ovules; Angiosperms show double fertilisation.',
      sampleTopics: [
        { stem: 'Which pigment combination characterises Rhodophyceae (red algae)?', opts: ['Chlorophyll a, d and phycoerythrin', 'Chlorophyll a, b only', 'Fucoxanthin only', 'Bacteriochlorophyll'], ans: 'Chlorophyll a, d and phycoerythrin', sol: 'r-phycoerythrin imparts red colour and absorbs deep blue-green light.', year: 'NEET 2023', diff: 'easy' },
        { stem: 'Why are bryophytes called amphibians of the plant kingdom?', opts: ['They live on soil but require water for sexual reproduction', 'They live inside deep oceans', 'They possess true roots and xylem', 'They grow only on tree bark'], ans: 'They live on soil but require water for sexual reproduction', sol: 'Motile antherozoids swim through water to reach the archegonium.', year: 'NEET 2022', diff: 'easy' },
        { stem: 'Stored food material in Phaeophyceae (brown algae) is:', opts: ['Mannitol and laminarin', 'Floridean starch', 'Glycogen only', 'Sucrose crystals'], ans: 'Mannitol and laminarin', sol: 'Brown algae reserve complex carbohydrates mannitol and laminarin.', year: 'NEET 2024', diff: 'medium' },
        { stem: 'Which plant group is the first terrestrial group to possess vascular tissues (xylem & phloem)?', opts: ['Pteridophytes', 'Bryophytes', 'Chlorophyceae', 'Lichens'], ans: 'Pteridophytes', sol: 'Ferns and horsetails evolved true vascular bundles first.', year: 'NEET 2021', diff: 'easy' },
        { stem: 'Heterospory (producing microspores and megaspores) is seen in:', opts: ['Selaginella and Salvinia', 'Funaria and Sphagnum', 'Spirogyra and Ulothrix', 'Marchantia'], ans: 'Selaginella and Salvinia', sol: 'Selaginella and Salvinia are classic heterosporous pteridophytes.', year: 'NEET 2023', diff: 'medium' },
        { stem: 'Agar used in laboratories and ice-creams is obtained commercially from:', opts: ['Gelidium and Gracilaria', 'Chlorella and Spirulina', 'Pinus and Cycas', 'Sphagnum'], ans: 'Gelidium and Gracilaria', sol: 'Red algae Gelidium and Gracilaria yield commercial agar.', year: 'NEET 2022', diff: 'easy' },
        { stem: 'In gymnosperms like Cycas and Pinus, ovules are:', opts: ['Not enclosed by any ovary wall (naked)', 'Enclosed inside a fleshy fruit', 'Always aquatic', 'Formed without megaspores'], ans: 'Not enclosed by any ovary wall (naked)', sol: 'Gymnos = naked, sperma = seed; seeds remain exposed.', year: 'NCERT Exemplar', diff: 'easy' },
        { stem: 'Double fertilisation (syngamy + triple fusion) is a unique event in:', opts: ['Angiosperms', 'Gymnosperms', 'Bryophytes', 'Algae'], ans: 'Angiosperms', sol: 'Flowering plants uniquely form both a diploid zygote and triploid endosperm.', year: 'NEET 2020', diff: 'easy' },
        { stem: 'Coralloid roots associated with N2-fixing cyanobacteria are found in:', opts: ['Cycas', 'Pinus', 'Marchantia', 'Pteris'], ans: 'Cycas', sol: 'Cycas coralloid roots host Anabaena/Nostoc.', year: 'NEET 2021', diff: 'medium' },
        { stem: 'Gemmae are green multicellular asexual buds formed in:', opts: ['Marchantia (liverworts)', 'Chlamydomonas', 'Sequoia', 'Wolffia'], ans: 'Marchantia (liverworts)', sol: 'Marchantia produces gemmae inside gemma cups on the thallus.', year: 'NEET 2019', diff: 'easy' },
      ],
    },
    {
      track: 'NEET',
      subject: 'Biology',
      chapter: 'Biological Classification',
      ncertMapping: 'NCERT Class 11 Ch. 2 · Biological Classification',
      summary: 'Whittaker 5-kingdom system, Archaebacteria, Mycoplasma, Protista diatoms, Fungi classes, and Viruses/Viroids.',
      content:
        'R.H. Whittaker proposed Monera, Protista, Fungi, Plantae, and Animalia. Mycoplasma are the smallest living cells lacking a cell wall. Diatoms have indestructible silica cell walls. Viroids discovered by T.O. Diener are free infectious RNA lacking protein coat.',
      sampleTopics: [
        { stem: 'Which organisms completely lack a cell wall and can survive without oxygen?', opts: ['Mycoplasma', 'Cyanobacteria', 'Diatoms', 'Methanogens'], ans: 'Mycoplasma', sol: 'Mycoplasma are wall-less prokaryotes, smallest known living cells.', year: 'NEET 2023', diff: 'easy' },
        { stem: 'Viroids differ from viruses in having:', opts: ['RNA molecules without a protein coat', 'DNA with capsid', 'Cellulose walls', '80S ribosomes'], ans: 'RNA molecules without a protein coat', sol: 'T.O. Diener discovered potato spindle tuber viroid is naked low-MW RNA.', year: 'NEET 2024', diff: 'medium' },
        { stem: 'Diatomaceous earth is formed from cell walls of diatoms rich in:', opts: ['Silica', 'Chitin', 'Peptidoglycan', 'Calcium carbonate'], ans: 'Silica', sol: 'Diatom frustules are embedded with indestructible silica.', year: 'NEET 2022', diff: 'easy' },
        { stem: 'Methanogens present in the gut of ruminant animals produce:', opts: ['Biogas (methane)', 'Oxygen', 'Ammonia gas only', 'Chlorine'], ans: 'Biogas (methane)', sol: 'Methanogenic archaebacteria generate CH4 from dung.', year: 'NEET 2021', diff: 'easy' },
        { stem: 'Cell walls of most Fungi are composed of:', opts: ['Chitin and polysaccharides', 'Peptidoglycan', 'Silica', 'Suberin'], ans: 'Chitin and polysaccharides', sol: 'Fungal cell walls contain chitin rather than plant cellulose.', year: 'NEET 2020', diff: 'easy' },
        { stem: 'Which group of fungi is commonly called "imperfect fungi" because sexual phase is unknown?', opts: ['Deuteromycetes', 'Ascomycetes', 'Basidiomycetes', 'Phycomycetes'], ans: 'Deuteromycetes', sol: 'Only asexual/vegetative phases (conidia) are known in Deuteromycetes.', year: 'NEET 2023', diff: 'medium' },
        { stem: 'Red tides in sea are caused by rapid multiplication of dinoflagellate:', opts: ['Gonyaulax', 'Euglena', 'Paramecium', 'Trypanosoma'], ans: 'Gonyaulax', sol: 'Gonyaulax blooms turn sea water red and release toxins.', year: 'NEET 2022', diff: 'medium' },
        { stem: 'In lichens, the algal component (phycobiont) and fungal component (mycobiont) show:', opts: ['Symbiotic mutualism', 'Parasitism', 'Predation', 'Amensalism'], ans: 'Symbiotic mutualism', sol: 'Algae prepare food while fungi provide shelter and mineral absorption.', year: 'NCERT Exemplar', diff: 'easy' },
        { stem: 'Nitrogen-fixing specialised cells called heterocysts are present in:', opts: ['Nostoc and Anabaena', 'Escherichia coli', 'Amoeba', 'Mucor'], ans: 'Nostoc and Anabaena', sol: 'Filamentous cyanobacteria fix atmospheric N2 inside thick-walled heterocysts.', year: 'NEET 2021', diff: 'easy' },
        { stem: 'Who proposed the Five Kingdom Classification in 1969?', opts: ['R.H. Whittaker', 'Carl Linnaeus', 'Aristotle', 'Ernst Mayr'], ans: 'R.H. Whittaker', sol: 'Whittaker classified organisms using cell structure, nutrition, and phylogeny.', year: 'NEET 2019', diff: 'easy' },
      ],
    },
    {
      track: 'JEE',
      subject: 'Physics',
      chapter: 'Rotational Mechanics',
      ncertMapping: 'NCERT Class 11 Ch. 6 · Rotational Dynamics (JEE Pattern)',
      summary: 'Instantaneous axis of rotation, conservation of angular momentum in collisions, and toppling criteria.',
      content:
        'For a rigid body in combined translation and rotation, v_P = v_cm + omega x r_P. Angular momentum about a fixed origin O is L = r_cm x M v_cm + I_cm omega. Toppling occurs when normal reaction shifts past the edge.',
      sampleTopics: [
        { stem: 'A uniform rod of mass M and length L is pivoted at one end and released from horizontal. Initial angular acceleration is:', opts: ['3g / (2L)', 'g / L', '2g / L', 'g / (2L)'], ans: '3g / (2L)', sol: 'tau = Mg(L/2) = I*alpha = (ML²/3)*alpha -> alpha = 3g/(2L).', year: 'JEE Main 2023', diff: 'medium' },
        { stem: 'A disc of radius R and mass M rolls without slipping with speed v. Total kinetic energy is:', opts: ['(3/4)Mv²', '(1/2)Mv²', 'Mv²', '(7/10)Mv²'], ans: '(3/4)Mv²', sol: 'KE = ½Mv² + ½(½MR²)(v/R)² = (3/4)Mv².', year: 'JEE Main 2024', diff: 'medium' },
        { stem: 'Moment of inertia of a uniform square plate of mass M and side a about a diagonal is:', opts: ['Ma²/12', 'Ma²/6', 'Ma²/3', 'Ma²/24'], ans: 'Ma²/12', sol: 'By symmetry Ix = Iy = Ma²/12; diagonals are perpendicular and equal -> I_diag = Ma²/12.', year: 'JEE Main 2022', diff: 'hard' },
        { stem: 'On a rough horizontal surface, a sphere rolls purely with acceleration a_cm. Static friction must satisfy:', opts: ['f <= mu_s N', 'f = mu_k N always', 'f = 0 always', 'f > N'], ans: 'f <= mu_s N', sol: 'Pure rolling involves zero slipping at contact, governed by static friction.', year: 'JEE Main 2021', diff: 'medium' },
        { stem: 'A particle of mass m moves along line y = b with constant speed v. Angular momentum about origin is:', opts: ['mvb (constant)', '0', 'mvb²', 'Increases linearly'], ans: 'mvb (constant)', sol: 'Perpendicular distance from origin to path y = b is always b, so L = mvb.', year: 'JEE Main 2020', diff: 'easy' },
        { stem: 'Ratio of rotational KE to total KE of a rolling solid cylinder is:', opts: ['1 : 3', '1 : 2', '2 : 5', '2 : 7'], ans: '1 : 3', sol: 'K_rot / K_total = (¼Mv²) / (¾Mv²) = 1/3.', year: 'JEE Main 2023', diff: 'medium' },
        { stem: 'Two discs of moments of inertia I1 and I2 spin with omega1 and omega2 coaxially and are coupled. Common omega is:', opts: ['(I1ω1 + I2ω2)/(I1 + I2)', '(ω1 + ω2)/2', 'I1ω1/I2', '0'], ans: '(I1ω1 + I2ω2)/(I1 + I2)', sol: 'Conservation of axial angular momentum gives L_i = L_f.', year: 'JEE Main 2022', diff: 'easy' },
        { stem: 'A thin hollow cylinder and a solid cylinder roll down the same rough incline from rest. Ratio of times t_hollow / t_solid is:', opts: ['sqrt(4/3)', 'sqrt(3/4)', '2', '1'], ans: 'sqrt(4/3)', sol: 'a ~ 1/(1+I/MR²): 1/2 vs 2/3, so t ~ 1/sqrt(a) gives sqrt(4/3).', year: 'JEE Main 2024', diff: 'hard' },
        { stem: 'If the radius of Earth shrinks to half with mass unchanged, duration of the day becomes:', opts: ['6 hours', '12 hours', '48 hours', '24 hours'], ans: '6 hours', sol: 'I ~ R², so I drops by 4 -> T drops by 4 -> 24/4 = 6 hours.', year: 'JEE Main 2021', diff: 'medium' },
        { stem: 'Work done by torque tau over angular displacement theta is:', opts: ['integral(tau dθ)', 'tau / θ', 'I θ', 'tau × v'], ans: 'integral(tau dθ)', sol: 'Rotational analogue of integral(F dx) is integral(tau dθ).', year: 'NCERT Exemplar', diff: 'easy' },
      ],
    },
    {
      track: 'JEE',
      subject: 'Physics',
      chapter: 'Thermodynamics',
      ncertMapping: 'NCERT Class 11 Ch. 11 · Heat & Thermodynamics (JEE Pattern)',
      summary: 'Polytropic molar heat capacity, P-V indicator diagrams, and reversible Carnot refrigerators.',
      content:
        'For polytropic process PV^n = const, molar heat capacity C = Cv + R/(1 - n). Coefficient of performance of a refrigerator COP = Q2/W = T2/(T1 - T2). Root mean square speed v_rms = sqrt(3RT/M).',
      sampleTopics: [
        { stem: 'Slope of an adiabatic P-V curve compared to an isothermal curve at the same state (P, V) is:', opts: ['gamma times steeper', '1/gamma times', 'Equal', 'Positive'], ans: 'gamma times steeper', sol: '(dP/dV)_ad = -gamma P/V while (dP/dV)_iso = -P/V.', year: 'JEE Main 2023', diff: 'medium' },
        { stem: 'Molar heat capacity in a polytropic process PV^n = constant is:', opts: ['Cv + R/(1 - n)', 'Cp - R/n', 'Cv - R/(n + 1)', 'R/(gamma - 1)'], ans: 'Cv + R/(1 - n)', sol: 'Derived from dQ = n_mol Cv dT + P dV with PV^n = const.', year: 'JEE Main 2024', diff: 'hard' },
        { stem: 'If temperature of an ideal gas increases from 300 K to 1200 K, v_rms becomes:', opts: ['2 times', '4 times', 'sqrt(2) times', 'Unchanged'], ans: '2 times', sol: 'v_rms is proportional to sqrt(T); sqrt(1200/300) = 2.', year: 'JEE Main 2022', diff: 'easy' },
        { stem: 'Coefficient of performance (COP) of a Carnot refrigerator operating between 250 K and 300 K is:', opts: ['5', '6', '0.2', '4'], ans: '5', sol: 'COP = T_cold / (T_hot - T_cold) = 250 / (300 - 250) = 5.', year: 'JEE Main 2023', diff: 'medium' },
        { stem: 'In free expansion of an ideal gas into vacuum inside an insulated container, which is true?', opts: ['Q = 0, W = 0, ΔU = 0', 'W > 0, ΔU < 0', 'Q > 0', 'T doubles'], ans: 'Q = 0, W = 0, ΔU = 0', sol: 'Insulated walls give Q = 0 and expanding against vacuum gives W = 0.', year: 'JEE Main 2021', diff: 'medium' },
        { stem: 'Average translational kinetic energy of 1 molecule of an ideal gas at temperature T is:', opts: ['(3/2)k_B T', '(3/2)RT', '(1/2)k_B T', '(5/2)k_B T'], ans: '(3/2)k_B T', sol: '3 translational degrees of freedom each contribute ½k_B T.', year: 'JEE Main 2020', diff: 'easy' },
        { stem: 'Ratio of adiabatic bulk modulus to isothermal bulk modulus of an ideal gas is:', opts: ['gamma', '1/gamma', 'gamma - 1', '1'], ans: 'gamma', sol: 'B_ad = gamma P and B_iso = P, hence ratio is gamma.', year: 'JEE Main 2022', diff: 'medium' },
        { stem: 'Area enclosed inside a clockwise cyclic P-V loop represents:', opts: ['Positive net work done by the gas', 'Negative work done', 'Zero work', 'Entropy change'], ans: 'Positive net work done by the gas', sol: 'Expansion at higher P minus compression at lower P yields net positive area.', year: 'JEE Main 2021', diff: 'easy' },
        { stem: 'For a diatomic rigid rotor gas at room temperature, Cp / Cv equals:', opts: ['1.4 (7/5)', '1.67 (5/3)', '1.33 (4/3)', '2.0'], ans: '1.4 (7/5)', sol: 'f = 5 (3 trans + 2 rot) -> Cv = 5R/2, Cp = 7R/2 -> gamma = 1.4.', year: 'NCERT Exemplar', diff: 'easy' },
        { stem: '1 mole of ideal gas goes from (P0, V0) to (2P0, 2V0). Change in temperature ΔT is:', opts: ['3P0 V0 / R', 'P0 V0 / R', '2P0 V0 / R', '4P0 V0 / R'], ans: '3P0 V0 / R', sol: 'T_i = P0V0/R, T_f = 4P0V0/R, so ΔT = 3P0V0/R.', year: 'JEE Main 2024', diff: 'medium' },
      ],
    },
    {
      track: 'JEE',
      subject: 'Chemistry',
      chapter: 'Atomic Structure',
      ncertMapping: 'NCERT Class 11 Ch. 2 · Structure of Atom',
      summary: 'Bohr radii/energies, de Broglie wavelength, Heisenberg uncertainty, and quantum numbers.',
      content:
        'Bohr radius r_n = 0.529 n²/Z Å; E_n = -13.6 Z²/n² eV. de Broglie lambda = h/(mv). Heisenberg principle: dx * dp >= h/(4pi). Radial nodes = n - l - 1; angular nodes = l.',
      sampleTopics: [
        { stem: 'Number of radial nodes in a 3p orbital is:', opts: ['1', '0', '2', '3'], ans: '1', sol: 'Radial nodes = n - l - 1 = 3 - 1 - 1 = 1.', year: 'JEE Main 2023', diff: 'easy' },
        { stem: 'Energy of electron in the second Bohr orbit (n=2) of Hydrogen atom is:', opts: ['-3.4 eV', '-13.6 eV', '-1.51 eV', '-6.8 eV'], ans: '-3.4 eV', sol: 'E_2 = -13.6 / 2² = -3.4 eV.', year: 'JEE Main 2022', diff: 'easy' },
        { stem: 'Maximum number of electrons in a subshell with azimuthal quantum number l = 2 (d-subshell) is:', opts: ['10', '6', '14', '2'], ans: '10', sol: 'Orbitals = 2l + 1 = 5; max electrons = 2(2l + 1) = 10.', year: 'JEE Main 2021', diff: 'easy' },
        { stem: 'Shortest wavelength in Lyman series of Hydrogen corresponds to transition:', opts: ['n = infinity -> n = 1', 'n = 2 -> n = 1', 'n = 3 -> n = 2', 'n = 4 -> n = 1'], ans: 'n = infinity -> n = 1', sol: 'Maximum energy gap gives minimum wavelength (series limit).', year: 'JEE Main 2024', diff: 'medium' },
        { stem: 'Which set of quantum numbers (n, l, m_l, m_s) is NOT valid?', opts: ['(3, 3, -1, +1/2)', '(3, 2, -2, +1/2)', '(2, 1, 0, -1/2)', '(4, 0, 0, +1/2)'], ans: '(3, 3, -1, +1/2)', sol: 'l must satisfy 0 <= l <= n - 1, so l = 3 is invalid when n = 3.', year: 'JEE Main 2023', diff: 'easy' },
        { stem: 'According to de Broglie relation, if kinetic energy of an electron quadruples, its wavelength becomes:', opts: ['Half', 'Double', 'Four times', 'One-fourth'], ans: 'Half', sol: 'lambda = h / sqrt(2mK); K -> 4K makes lambda -> lambda/2.', year: 'JEE Main 2022', diff: 'medium' },
        { stem: 'Ground state electronic configuration of Chromium (Z = 24) is:', opts: ['[Ar] 3d5 4s1', '[Ar] 3d4 4s2', '[Ar] 3d6 4s0', '[Ar] 3d3 4s2'], ans: '[Ar] 3d5 4s1', sol: 'Half-filled 3d5 subshell gains extra exchange energy stability.', year: 'JEE Main 2020', diff: 'easy' },
        { stem: 'Orbital angular momentum of an electron in a p-orbital (l = 1) is:', opts: ['sqrt(2) h / (2pi)', 'h / (2pi)', 'sqrt(6) h / (2pi)', '0'], ans: 'sqrt(2) h / (2pi)', sol: 'sqrt(l(l+1)) * h/(2pi) = sqrt(2) * hbar.', year: 'JEE Main 2021', diff: 'medium' },
        { stem: 'Photoelectric threshold frequency depends on:', opts: ['Work function of the metal', 'Intensity of light', 'Exposure duration', 'Plate area'], ans: 'Work function of the metal', sol: 'h nu_0 = phi (characteristic work function of the metal surface).', year: 'NCERT Exemplar', diff: 'easy' },
        { stem: 'Angular nodes present in a 4d orbital equal:', opts: ['2', '1', '3', '4'], ans: '2', sol: 'Number of angular nodes = l = 2 for any d-orbital.', year: 'JEE Main 2023', diff: 'easy' },
      ],
    },
    {
      track: 'JEE',
      subject: 'Chemistry',
      chapter: 'GOC & Isomerism',
      ncertMapping: 'NCERT Class 11 Ch. 8 · Organic Chemistry Basic Principles',
      summary: 'Inductive, resonance, hyperconjugation stability of carbocations, and IUPAC nomenclature.',
      content:
        'Stability order of alkyl carbocations: 3° > 2° > 1° > CH3+ due to +I and hyperconjugation (number of alpha-H atoms). Aromaticity follows Huckel rule: planar, cyclic, conjugated with (4n + 2) pi electrons.',
      sampleTopics: [
        { stem: 'Which carbocation is the most stable due to hyperconjugation?', opts: ['(CH3)3C⁺ (tert-butyl)', '(CH3)2CH⁺', 'CH3CH2⁺', 'CH3⁺'], ans: '(CH3)3C⁺ (tert-butyl)', sol: 'tert-butyl carbocation has 9 alpha-hydrogens stabilising the positive charge.', year: 'JEE Main 2023', diff: 'easy' },
        { stem: 'According to Huckel rule, an aromatic cyclic planar conjugated system has:', opts: ['(4n + 2) pi electrons', '4n pi electrons', 'Odd number of pi electrons', 'Only sigma bonds'], ans: '(4n + 2) pi electrons', sol: 'Benzene (6 pi, n=1) and naphthalene (10 pi, n=2) satisfy 4n + 2.', year: 'JEE Main 2022', diff: 'easy' },
        { stem: 'Among CH3COOH, ClCH2COOH, Cl2CHCOOH, and Cl3CCOOH, the strongest acid is:', opts: ['Cl3CCOOH', 'CH3COOH', 'ClCH2COOH', 'Cl2CHCOOH'], ans: 'Cl3CCOOH', sol: 'Three strongly electron-withdrawing -Cl groups (-I effect) stabilise carboxylate ion best.', year: 'JEE Main 2024', diff: 'easy' },
        { stem: 'Geometrical (cis-trans) isomerism is exhibited by:', opts: ['But-2-ene', 'Propene', 'Ethene', 'But-1-ene'], ans: 'But-2-ene', sol: 'Restricted rotation around C=C with two different groups on each carbon.', year: 'JEE Main 2021', diff: 'easy' },
        { stem: 'Electrophile generated in nitration of benzene using conc. HNO3 + conc. H2SO4 is:', opts: ['NO2⁺ (nitronium ion)', 'NO2⁻', 'NO⁺', 'NH4⁺'], ans: 'NO2⁺ (nitronium ion)', sol: 'H2SO4 protonates HNO3 to generate the strong electrophile NO2+.', year: 'JEE Main 2023', diff: 'medium' },
        { stem: 'Tautomerism (keto-enol) involves rapid shift of:', opts: ['A proton (H⁺) and a pi bond', 'A methyl radical', 'Two sigma bonds', 'An oxygen atom'], ans: 'A proton (H⁺) and a pi bond', sol: 'Alpha-H migrates to carbonyl oxygen with pi-bond shift.', year: 'JEE Main 2020', diff: 'medium' },
        { stem: 'Which species is anti-aromatic among the following planar rings?', opts: ['Cyclobutadiene (4 pi e-)', 'Benzene (6 pi e-)', 'Cyclopentadienyl anion (6 pi e-)', 'Tropylium cation (6 pi e-)'], ans: 'Cyclobutadiene (4 pi e-)', sol: '4n pi electrons (4 pi) in a planar conjugated ring makes it anti-aromatic.', year: 'JEE Main 2024', diff: 'hard' },
        { stem: 'Metamerism is shown by compounds having:', opts: ['Different alkyl chains on either side of a functional group', 'Different functional groups', 'Only optical activity', 'Identical carbon skeleton'], ans: 'Different alkyl chains on either side of a functional group', sol: 'Example: diethyl ether vs methyl propyl ether.', year: 'NCERT Exemplar', diff: 'easy' },
        { stem: 'IUPAC name of CH3-CH(OH)-CH2-COOH is:', opts: ['3-hydroxybutanoic acid', '2-hydroxybutanoic acid', '3-carboxypropan-2-ol', 'Butan-3-ol-1-oic acid'], ans: '3-hydroxybutanoic acid', sol: '-COOH gets priority position 1, placing -OH at C-3.', year: 'JEE Main 2022', diff: 'easy' },
        { stem: 'Homolytic cleavage of a covalent bond produces:', opts: ['Free radicals', 'Carbocations', 'Carbanions', 'Zwitterions'], ans: 'Free radicals', sol: 'Equal sharing of the electron pair yields neutral unpaired-electron radicals.', year: 'JEE Main 2021', diff: 'easy' },
      ],
    },
    {
      track: 'JEE',
      subject: 'Maths',
      chapter: 'Quadratic Equations',
      ncertMapping: 'NCERT Class 11 Ch. 4 · Complex Numbers & Quadratic Equations',
      summary: 'Discriminant analysis, Vieta root relations, location of roots, and common root conditions.',
      content:
        'For ax² + bx + c = 0, sum of roots alpha + beta = -b/a and product alpha*beta = c/a. For real roots, D = b² - 4ac >= 0. If a > 0 and D < 0, then ax² + bx + c > 0 for all real x.',
      sampleTopics: [
        { stem: 'If roots of x² - 5x + k = 0 differ by 1, then k equals:', opts: ['6', '4', '5', '3'], ans: '6', sol: '(alpha - beta)² = (alpha + beta)² - 4*alpha*beta => 1 = 25 - 4k => k = 6.', year: 'JEE Main 2023', diff: 'easy' },
        { stem: 'For what values of k does x² + 2kx + 9 = 0 have equal real roots?', opts: ['k = ±3', 'k = 9', 'k = 0', 'k = ±1'], ans: 'k = ±3', sol: 'D = 4k² - 36 = 0 => k² = 9 => k = ±3.', year: 'JEE Main 2022', diff: 'easy' },
        { stem: 'If alpha, beta are roots of 2x² - 6x + 3 = 0, find alpha² + beta²:', opts: ['6', '9', '3', '12'], ans: '6', sol: 'alpha+beta = 3, alpha*beta = 3/2 => alpha²+beta² = 9 - 2(3/2) = 6.', year: 'JEE Main 2024', diff: 'medium' },
        { stem: 'Minimum value of f(x) = x² - 4x + 7 for real x is:', opts: ['3', '7', '0', '-4'], ans: '3', sol: 'f(x) = (x - 2)² + 3 >= 3, attained at x = 2.', year: 'JEE Main 2021', diff: 'easy' },
        { stem: 'If x² + x + 1 = 0 has roots omega and omega², then omega^9 + omega^10 equals:', opts: ['1 + omega = -omega²', '0', '2', '3'], ans: '1 + omega = -omega²', sol: 'omega^9 = 1 and omega^10 = omega, and 1 + omega + omega² = 0.', year: 'JEE Main 2023', diff: 'medium' },
        { stem: 'Condition for ax² + bx + c > 0 for all real x is:', opts: ['a > 0 and D < 0', 'a < 0 and D > 0', 'a > 0 and D > 0', 'b = 0 only'], ans: 'a > 0 and D < 0', sol: 'Upward parabola with no real x-intercepts stays strictly positive.', year: 'JEE Main 2020', diff: 'easy' },
        { stem: 'Product of all real roots of |x|² - 5|x| + 6 = 0 is:', opts: ['36', '6', '-36', '12'], ans: '36', sol: '|x| = 2 or 3 => roots are ±2, ±3 whose product is 2*(-2)*3*(-3) = 36.', year: 'JEE Main 2024', diff: 'medium' },
        { stem: 'If 2 + i is a root of x² + px + q = 0 with real coefficients p, q, then (p, q) is:', opts: ['(-4, 5)', '(4, 5)', '(-4, 3)', '(2, 5)'], ans: '(-4, 5)', sol: 'Conjugate root 2 - i gives sum 4 = -p and product 5 = q.', year: 'JEE Main 2022', diff: 'easy' },
        { stem: 'Number of real solutions of x² + 4|x| + 5 = 0 is:', opts: ['0', '2', '4', '1'], ans: '0', sol: 'Every term is non-negative and +5 keeps LHS >= 5.', year: 'NCERT Exemplar', diff: 'easy' },
        { stem: 'If one root of x² - px + 12 = 0 is 4 while x² + px + q = 0 has equal roots, q is:', opts: ['49/4', '49', '7/2', '12'], ans: '49/4', sol: '4² - 4p + 12 = 0 => p = 7; equal roots => 49 - 4q = 0 => q = 49/4.', year: 'JEE Main 2023', diff: 'hard' },
      ],
    },
    {
      track: 'JEE',
      subject: 'Maths',
      chapter: 'Trigonometric Functions',
      ncertMapping: 'NCERT Class 11 Ch. 3 · Trigonometric Functions',
      summary: 'Compound angles, multiple/submultiple identities, general solutions, and range of a sin x + b cos x.',
      content:
        'Range of a sin(theta) + b cos(theta) is [-sqrt(a^2+b^2), +sqrt(a^2+b^2)]. General solution of sin x = sin alpha is x = n*pi + (-1)^n alpha. cos 2x = 1 - 2 sin²x = 2 cos²x - 1.',
      sampleTopics: [
        { stem: 'Maximum value of 3 sin(x) + 4 cos(x) is:', opts: ['5', '7', '4', '3'], ans: '5', sol: 'Maximum of a sin x + b cos x is sqrt(3² + 4²) = 5.', year: 'JEE Main 2023', diff: 'easy' },
        { stem: 'Value of sin(75°) is:', opts: ['(sqrt(6) + sqrt(2)) / 4', '(sqrt(6) - sqrt(2)) / 4', 'sqrt(3)/2', '1/2'], ans: '(sqrt(6) + sqrt(2)) / 4', sol: 'sin(45+30) = sin45 cos30 + cos45 sin30.', year: 'JEE Main 2022', diff: 'easy' },
        { stem: 'If tan A = 1/2 and tan B = 1/3, then A + B (acute) equals:', opts: ['45° (π/4)', '30° (π/6)', '60° (π/3)', '90° (π/2)'], ans: '45° (π/4)', sol: 'tan(A+B) = (1/2 + 1/3) / (1 - 1/6) = (5/6)/(5/6) = 1.', year: 'JEE Main 2024', diff: 'easy' },
        { stem: 'Principal value of cos(2π/3) is:', opts: ['-1/2', '1/2', '-sqrt(3)/2', 'sqrt(3)/2'], ans: '-1/2', sol: 'cos(pi - pi/3) = -cos(pi/3) = -1/2.', year: 'JEE Main 2020', diff: 'easy' },
        { stem: 'General solution of sin(2x) = 0 is:', opts: ['nπ / 2', '2nπ', 'nπ', '(2n+1)π/2'], ans: 'nπ / 2', sol: '2x = nπ gives x = nπ/2 for integer n.', year: 'JEE Main 2021', diff: 'easy' },
        { stem: 'Simplify (1 - cos 2θ) / sin 2θ:', opts: ['tan θ', 'cot θ', 'sin θ', '2 tan θ'], ans: 'tan θ', sol: '(2 sin²θ) / (2 sinθ cosθ) = tan θ.', year: 'JEE Main 2022', diff: 'easy' },
        { stem: 'Value of cos(20°) cos(40°) cos(80°) is:', opts: ['1/8', '1/4', '1/2', '3/8'], ans: '1/8', sol: 'Standard product identity cos θ cos(60-θ) cos(60+θ) = ¼ cos 3θ = ¼ cos 60° = 1/8.', year: 'JEE Main 2023', diff: 'hard' },
        { stem: 'Range of sin²x + cos⁴x for real x is:', opts: ['[3/4, 1]', '[0, 1]', '[1/2, 1]', '[1/4, 1]'], ans: '[3/4, 1]', sol: 'Write as cos⁴x - cos²x + 1 = (cos²x - 1/2)² + 3/4, bounded in [3/4, 1].', year: 'JEE Main 2024', diff: 'hard' },
        { stem: 'If sin x + cosec x = 2, then sin^8(x) + cosec^8(x) is:', opts: ['2', '256', '16', '0'], ans: '2', sol: 'sin x = 1 is the only real solution, so 1 + 1 = 2.', year: 'NCERT Exemplar', diff: 'medium' },
        { stem: 'Period of f(x) = sin(3x) is:', opts: ['2π / 3', '2π', '6π', 'π / 3'], ans: '2π / 3', sol: 'Period of sin(kx) is 2π / |k| = 2π / 3.', year: 'JEE Main 2021', diff: 'easy' },
      ],
    },
  ];

  const notes: Omit<CompetitiveNote, 'isSample'>[] = [];
  const questionsList: Omit<CompetitiveQuestion, 'isSample'>[] = [];

  for (const ch of chapters) {
    const slug = `${ch.track.toLowerCase()}_${ch.subject.toLowerCase()}_${ch.chapter.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
    notes.push({
      id: `note_${slug}`,
      track: ch.track,
      subject: ch.subject,
      chapter: ch.chapter,
      classLabel: 'Class 11',
      title: `${ch.chapter} · Concept Notes (Sample)`,
      ncertMapping: ch.ncertMapping,
      summary: ch.summary,
      content: ch.content,
      updatedBy: 'Classory Academic Team',
    });

    ch.sampleTopics.forEach((t, idx) => {
      questionsList.push({
        id: `cq_${slug}_${idx + 1}`,
        track: ch.track,
        subject: ch.subject,
        chapter: ch.chapter,
        classLabel: 'Class 11',
        difficulty: t.diff,
        yearTag: t.year,
        prompt: t.stem,
        options: t.opts,
        correctAnswer: t.ans,
        solution: t.sol,
      });
    });
  }

  return { notes, questions: questionsList };
}

export async function getCompetitiveOverview(tenant: TenantBranding): Promise<CompetitiveOverviewData> {
  const premiumActive = tenant.plan === 'enterprise_premium';
  if (!premiumActive) {
    return {
      premiumActive: false,
      adoptedTracks: [],
      notes: [],
      questions: [],
      assessments: [],
      batchReports: [],
    };
  }

  try {
    const [adoptedRows, notesRows, qRows, aRows] = await Promise.all([
      db
        .select({ track: competitiveAdoptedTracks.track })
        .from(competitiveAdoptedTracks)
        .where(eq(competitiveAdoptedTracks.tenantId, tenant.id)),
      db
        .select()
        .from(competitiveNotes)
        .where(eq(competitiveNotes.tenantId, tenant.id))
        .orderBy(asc(competitiveNotes.track), asc(competitiveNotes.subject), asc(competitiveNotes.chapter)),
      db
        .select()
        .from(competitiveQuestions)
        .where(eq(competitiveQuestions.tenantId, tenant.id))
        .orderBy(asc(competitiveQuestions.track), asc(competitiveQuestions.subject), asc(competitiveQuestions.id)),
      db
        .select()
        .from(competitiveAssessments)
        .where(eq(competitiveAssessments.tenantId, tenant.id))
        .orderBy(asc(competitiveAssessments.track), asc(competitiveAssessments.kind)),
    ]);

    const adoptedTracks = adoptedRows.map((r) => r.track as CompetitiveTrackId);

    const notes: CompetitiveNote[] = notesRows.map((r) => ({
      id: r.id,
      track: r.track as CompetitiveTrackId,
      subject: r.subject,
      chapter: r.chapter,
      classLabel: r.classLabel,
      title: r.title,
      ncertMapping: r.ncertMapping,
      summary: r.summary,
      content: r.content,
      isSample: Boolean(r.isSample),
      updatedBy: r.updatedBy,
    }));

    const questionsList: CompetitiveQuestion[] = qRows.map((r) => ({
      id: r.id,
      track: r.track as CompetitiveTrackId,
      subject: r.subject,
      chapter: r.chapter,
      classLabel: r.classLabel,
      difficulty: r.difficulty as DifficultyLevel,
      yearTag: r.yearTag,
      prompt: r.prompt,
      options: JSON.parse(r.optionsJson || '[]') as string[],
      correctAnswer: r.correctAnswer,
      solution: r.solution,
      isSample: Boolean(r.isSample),
    }));
    const qMap = new Map(questionsList.map((q) => [q.id, q]));

    const assessments: CompetitiveAssessment[] = aRows.map((r) => {
      const qIds = JSON.parse(r.questionIdsJson || '[]') as string[];
      const mapped = qIds.map((id) => qMap.get(id)).filter((q): q is CompetitiveQuestion => Boolean(q));
      return {
        id: r.id,
        track: r.track as CompetitiveTrackId,
        kind: r.kind as 'chapter_test' | 'unit_test' | 'full_mock',
        title: r.title,
        patternLabel: r.patternLabel,
        durationMinutes: r.durationMinutes,
        maxMarks: r.maxMarks,
        scheduleTag: r.scheduleTag,
        questionCount: mapped.length,
        isSample: Boolean(r.isSample),
        questions: mapped.slice(0, 15),
      };
    });

    const neetSummary = summarizeBatchWeakAreas([
      { studentName: 'Priya S', chapter: 'Rotation', subject: 'Physics', percent: 54 },
      { studentName: 'Priya S', chapter: 'Plant kingdom', subject: 'Biology', percent: 76 },
      { studentName: 'Karthik M', chapter: 'Rotation', subject: 'Physics', percent: 48 },
      { studentName: 'Karthik M', chapter: 'Thermodynamics', subject: 'Physics', percent: 52 },
      { studentName: 'Divya R', chapter: 'Thermodynamics', subject: 'Physics', percent: 58 },
      { studentName: 'Divya R', chapter: 'Plant kingdom', subject: 'Biology', percent: 55 },
      { studentName: 'Sanjay K', chapter: 'Plant kingdom', subject: 'Biology', percent: 41 },
      { studentName: 'Sanjay K', chapter: 'Chemical Bonding', subject: 'Chemistry', percent: 72 },
    ]);

    const jeeSummary = summarizeBatchWeakAreas([
      { studentName: 'Aravind T', chapter: 'Thermodynamics', subject: 'Physics', percent: 49 },
      { studentName: 'Aravind T', chapter: 'Quadratic Equations', subject: 'Maths', percent: 56 },
      { studentName: 'Harini P', chapter: 'Rotational Mechanics', subject: 'Physics', percent: 64 },
      { studentName: 'Harini P', chapter: 'Quadratic Equations', subject: 'Maths', percent: 51 },
      { studentName: 'Rohan M', chapter: 'GOC & Isomerism', subject: 'Chemistry', percent: 79 },
    ]);

    const batchReports: CompetitiveBatchReport[] = [
      {
        track: 'NEET',
        batchTitle: 'NEET batch · Mock 4 · 42 students (Sample cohort)',
        studentCount: 42,
        avgScorePercent: 61,
        weakestChapters: neetSummary.weakestChapters,
        studentWeaknesses: neetSummary.studentWeaknesses,
      },
      {
        track: 'JEE',
        batchTitle: 'JEE batch · Mock 2 · 38 students (Sample cohort)',
        studentCount: 38,
        avgScorePercent: 59,
        weakestChapters: jeeSummary.weakestChapters,
        studentWeaknesses: jeeSummary.studentWeaknesses,
      },
    ];

    return {
      premiumActive: true,
      adoptedTracks,
      notes,
      questions: questionsList,
      assessments,
      batchReports,
    };
  } catch (error) {
    console.error('Database query failed in getCompetitiveOverview:', error);
    throw new Error('Failed to load NEET & JEE library.', { cause: error });
  }
}

export async function adoptCompetitiveTracksIntoSchool(
  tenantId: string,
  tracks: CompetitiveTrackId[],
  actorName: string
): Promise<{ coursesAdded: number; questionsAdded: number; adoptedTracks: CompetitiveTrackId[] }> {
  const now = new Date().toISOString();
  let coursesAdded = 0;
  let questionsAdded = 0;

  try {
    const sample = buildSampleCompetitiveBank();

    for (const track of tracks) {
      await db
        .insert(competitiveAdoptedTracks)
        .values({ tenantId, track, adoptedAt: now })
        .onConflictDoNothing();

      const existingSeed = await db
        .select({ id: competitiveNotes.id })
        .from(competitiveNotes)
        .where(and(eq(competitiveNotes.tenantId, tenantId), eq(competitiveNotes.track, track)))
        .limit(1);

      if (!existingSeed[0]) {
        const notesToInsert = sample.notes
          .filter((x) => x.track === track)
          .map((n) => ({
            id: `${n.id}_${tenantId}`,
            tenantId,
            track: n.track,
            subject: n.subject,
            chapter: n.chapter,
            classLabel: n.classLabel,
            title: n.title,
            ncertMapping: n.ncertMapping,
            summary: n.summary,
            content: n.content,
            isSample: true,
            updatedBy: actorName,
            updatedAt: now,
          }));
        if (notesToInsert.length > 0) {
          await db.insert(competitiveNotes).values(notesToInsert).onConflictDoNothing();
        }

        const qsToInsert = sample.questions
          .filter((x) => x.track === track)
          .map((q) => ({
            id: `${q.id}_${tenantId}`,
            tenantId,
            track: q.track,
            subject: q.subject,
            chapter: q.chapter,
            classLabel: q.classLabel,
            difficulty: q.difficulty,
            yearTag: q.yearTag,
            prompt: q.prompt,
            optionsJson: JSON.stringify(q.options),
            correctAnswer: q.correctAnswer,
            solution: q.solution,
            isSample: true,
          }));
        if (qsToInsert.length > 0) {
          await db.insert(competitiveQuestions).values(qsToInsert).onConflictDoNothing();
        }
      }

      const courseId = `course_track_${track.toLowerCase()}_${tenantId}`;
      const [existingCourse, trackNotes, trackQs] = await Promise.all([
        db.select({ id: courses.id }).from(courses).where(eq(courses.id, courseId)).limit(1),
        db
          .select()
          .from(competitiveNotes)
          .where(and(eq(competitiveNotes.tenantId, tenantId), eq(competitiveNotes.track, track))),
        db
          .select()
          .from(competitiveQuestions)
          .where(and(eq(competitiveQuestions.tenantId, tenantId), eq(competitiveQuestions.track, track)))
          .limit(20),
      ]);

      if (!existingCourse[0] && trackNotes.length > 0) {
        const chapters = trackNotes.map((n, idx) => {
          const linkedQ = trackQs[idx];
          const opts = linkedQ ? (JSON.parse(linkedQ.optionsJson || '[]') as string[]) : ['True', 'False'];
          return {
            id: `ch_${track.toLowerCase()}_${idx + 1}`,
            title: `${idx + 1}. ${n.subject} · ${n.chapter}`,
            kind: 'notes',
            durationLabel: '12 min NCERT-mapped note',
            summary: n.summary,
            content: `${n.ncertMapping}\n\n${n.content}`,
            quizQuestion: {
              prompt: linkedQ ? linkedQ.prompt : `Check understanding of ${n.chapter}`,
              options: opts,
              correctIndex: linkedQ ? Math.max(0, opts.indexOf(linkedQ.correctAnswer)) : 0,
            },
          };
        });

        await db
          .insert(courses)
          .values({
            id: courseId,
            tenantId,
            title: `${track} Class 11 Foundation Pack (Sample)`,
            subject: track === 'NEET' ? 'Physics, Chemistry & Biology' : 'Physics, Chemistry & Maths',
            classLabel: 'Class 11',
            category: 'curriculum',
            description: `Loaded from ${track} NCERT-mapped library. Teachers can edit every note and question.`,
            chaptersJson: JSON.stringify(chapters),
            createdBy: actorName,
            createdAt: now,
          })
          .onConflictDoNothing();
        coursesAdded += 1;
      }

      for (const q of trackQs) {
        const targetId = `qb_imp_${q.id}_${tenantId}`.slice(0, 60);
        const inserted = await db
          .insert(questions)
          .values({
            id: targetId,
            tenantId,
            subject: q.subject,
            chapter: q.chapter,
            difficulty: q.difficulty,
            yearTag: q.yearTag,
            type: 'mcq',
            prompt: q.prompt,
            optionsJson: q.optionsJson,
            correctAnswer: q.correctAnswer,
            explanation: q.solution,
            createdBy: actorName,
            createdAt: now,
          })
          .onConflictDoNothing()
          .returning({ id: questions.id });
        if (inserted.length > 0) questionsAdded += 1;
      }
    }

    const adoptedRows = await db
      .select({ track: competitiveAdoptedTracks.track })
      .from(competitiveAdoptedTracks)
      .where(eq(competitiveAdoptedTracks.tenantId, tenantId));

    return {
      coursesAdded,
      questionsAdded,
      adoptedTracks: adoptedRows.map((r) => r.track as CompetitiveTrackId),
    };
  } catch (error) {
    console.error('Database query failed in adoptCompetitiveTracksIntoSchool:', error);
    throw new Error('Failed to adopt competitive tracks.', { cause: error });
  }
}

export async function getGroupOverview(groupId: string): Promise<GroupOverviewData | null> {
  try {
    const grpRows = await db.select().from(schoolGroups).where(eq(schoolGroups.id, groupId));
    const grp = grpRows[0];
    if (!grp) return null;

    const tenantRows = await db
      .select()
      .from(tenants)
      .where(eq(tenants.groupId, groupId))
      .orderBy(asc(tenants.createdAt));

    const branchIds = tenantRows.map((t) => t.id);

    const [allBranchTests, allBranchStudents, assetRows, transferRows] = await Promise.all([
      branchIds.length
        ? db.select({ tenantId: tests.tenantId }).from(tests).where(inArray(tests.tenantId, branchIds))
        : Promise.resolve([]),
      branchIds.length
        ? db
            .select({
              id: users.id,
              name: users.name,
              tenantId: users.tenantId,
              classLabel: users.classLabel,
              streakDays: users.streakDays,
            })
            .from(users)
            .where(and(eq(users.role, 'student'), inArray(users.tenantId, branchIds)))
            .orderBy(asc(users.name))
        : Promise.resolve([]),
      db
        .select()
        .from(groupLibraryAssets)
        .where(eq(groupLibraryAssets.groupId, groupId))
        .orderBy(desc(groupLibraryAssets.createdAt)),
      db
        .select()
        .from(studentTransfers)
        .where(eq(studentTransfers.groupId, groupId))
        .orderBy(desc(studentTransfers.transferredAt))
        .limit(20),
    ]);

    const metricsDefaults: Record<
      string,
      { practising: number; avg: number; flagged: number; tests: number; students: number }
    > = {
      tenant_st_marys: { practising: 86, avg: 74, flagged: 14, tests: 128, students: 1120 },
      tenant_stmarys_north: { practising: 81, avg: 70, flagged: 11, tests: 94, students: 680 },
      tenant_stmarys_town: { practising: 77, avg: 66, flagged: 18, tests: 76, students: 540 },
      tenant_stmarys_girls: { practising: 91, avg: 79, flagged: 6, tests: 112, students: 790 },
    };

    const testCounts = new Map<string, number>();
    for (const row of allBranchTests) {
      testCounts.set(row.tenantId, (testCounts.get(row.tenantId) ?? 0) + 1);
    }

    const studentCounts = new Map<string, number>();
    for (const s of allBranchStudents) {
      studentCounts.set(s.tenantId, (studentCounts.get(s.tenantId) ?? 0) + 1);
    }

    const branches: GroupBranchMetrics[] = tenantRows.map((t) => {
      const base = metricsDefaults[t.id] ?? { practising: 80, avg: 71, flagged: 8, tests: 50, students: 450 };
      return {
        tenantId: t.id,
        branchName: t.branchName || t.shortName,
        schoolName: t.name,
        subdomain: t.subdomain,
        practisingPercent: base.practising,
        avgScorePercent: base.avg,
        flaggedStudents: base.flagged,
        testsTaken: base.tests + (testCounts.get(t.id) ?? 0),
        activeStudents: base.students + Math.max(0, (studentCounts.get(t.id) ?? 0) - 1),
      };
    });

    const libraryAssets: GroupLibraryAsset[] = assetRows.map((a) => ({
      id: a.id,
      groupId: a.groupId,
      kind: a.kind as 'course' | 'test' | 'question',
      title: a.title,
      subject: a.subject,
      classLabel: a.classLabel,
      summary: a.summary,
      sharedToBranches: JSON.parse(a.sharedToBranchesJson || '[]') as string[],
      createdBy: a.createdBy,
      createdAt: a.createdAt,
    }));

    const branchNameMap = new Map(branches.map((b) => [b.tenantId, b.branchName]));

    return {
      groupId,
      groupName: grp.name,
      branches,
      libraryAssets,
      students: allBranchStudents.map((s) => ({
        id: s.id,
        name: s.name,
        tenantId: s.tenantId,
        branchName: branchNameMap.get(s.tenantId) ?? 'Main campus',
        classLabel: s.classLabel,
        streakDays: s.streakDays,
      })),
      transfers: transferRows.map((tr) => ({
        id: tr.id,
        groupId: tr.groupId,
        studentId: tr.studentId,
        studentName: tr.studentName,
        fromTenantId: tr.fromTenantId,
        fromBranchName: tr.fromBranchName,
        toTenantId: tr.toTenantId,
        toBranchName: tr.toBranchName,
        preservedRecordsCount: tr.preservedRecordsCount,
        transferredBy: tr.transferredBy,
        transferredAt: tr.transferredAt,
      })),
    };
  } catch (error) {
    console.error('Database query failed in getGroupOverview:', error);
    throw new Error('Failed to load group overview.', { cause: error });
  }
}

export async function transferStudentWithHistory(
  groupId: string,
  studentId: string,
  toTenantId: string,
  actorName: string
): Promise<StudentTransferRecord> {
  try {
    const studentRows = await db
      .select()
      .from(users)
      .where(and(eq(users.id, studentId), eq(users.role, 'student')));
    const student = studentRows[0];
    if (!student) throw new Error('Student not found.');

    const [fromRows, toRows] = await Promise.all([
      db.select().from(tenants).where(and(eq(tenants.id, student.tenantId), eq(tenants.groupId, groupId))),
      db.select().from(tenants).where(and(eq(tenants.id, toTenantId), eq(tenants.groupId, groupId))),
    ]);

    const fromTenant = fromRows[0];
    const toTenant = toRows[0];
    if (!fromTenant || !toTenant) {
      throw new Error('Both source and target branches must belong to your school group.');
    }

    const fromBranchName = fromTenant.branchName || fromTenant.shortName;
    const toBranchName = toTenant.branchName || toTenant.shortName;

    if (fromTenant.id === toTenantId) {
      throw new Error('Student is already enrolled in that branch.');
    }

    const [atts, progs, pracs] = await Promise.all([
      db.select({ id: examAttempts.id }).from(examAttempts).where(eq(examAttempts.userId, studentId)),
      db.select({ id: courseProgress.id }).from(courseProgress).where(eq(courseProgress.userId, studentId)),
      db.select({ id: practiceCompletions.id }).from(practiceCompletions).where(eq(practiceCompletions.userId, studentId)),
    ]);

    const merged = mergeTransferredStudentHistory(
      {
        examAttempts: atts.length,
        courseCompletions: progs.length,
        practiceDays: Math.max(pracs.length, student.streakDays),
      },
      fromBranchName,
      toBranchName
    );

    await Promise.all([
      db.update(users).set({ tenantId: toTenantId }).where(eq(users.id, studentId)),
      db.update(examAttempts).set({ tenantId: toTenantId }).where(eq(examAttempts.userId, studentId)),
      db.update(courseProgress).set({ tenantId: toTenantId }).where(eq(courseProgress.userId, studentId)),
      db.update(practiceCompletions).set({ tenantId: toTenantId }).where(eq(practiceCompletions.userId, studentId)),
      db.update(gamificationStats).set({ tenantId: toTenantId }).where(eq(gamificationStats.userId, studentId)),
      db.update(clayMessages).set({ tenantId: toTenantId }).where(eq(clayMessages.userId, studentId)),
    ]);

    const transferId = `tr_${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    await db.insert(studentTransfers).values({
      id: transferId,
      groupId,
      studentId,
      studentName: student.name,
      fromTenantId: fromTenant.id,
      fromBranchName,
      toTenantId,
      toBranchName,
      preservedRecordsCount: merged.preservedTotalRecords,
      transferredBy: actorName,
      transferredAt: now,
    });

    return {
      id: transferId,
      groupId,
      studentId,
      studentName: student.name,
      fromTenantId: fromTenant.id,
      fromBranchName,
      toTenantId,
      toBranchName,
      preservedRecordsCount: merged.preservedTotalRecords,
      transferredBy: actorName,
      transferredAt: now,
    };
  } catch (error) {
    if (error instanceof Error && (error.message.includes('Student') || error.message.includes('branch'))) {
      throw error;
    }
    console.error('Database query failed in transferStudentWithHistory:', error);
    throw new Error('Failed to transfer student.', { cause: error });
  }
}

export async function getDriveContents(
  tenantId: string,
  user: UserProfile
): Promise<{
  folders: DriveFolder[];
  files: DriveFileItem[];
  storageBackend: string;
}> {
  try {
    const [folderRows, fileRows] = await Promise.all([
      db
        .select()
        .from(driveFolders)
        .where(
          and(
            eq(driveFolders.tenantId, tenantId),
            or(eq(driveFolders.scope, 'school'), eq(driveFolders.ownerUserId, user.id))
          )
        )
        .orderBy(asc(driveFolders.createdAt)),
      db
        .select()
        .from(driveFiles)
        .where(
          and(
            eq(driveFiles.tenantId, tenantId),
            or(eq(driveFiles.scope, 'school'), eq(driveFiles.ownerUserId, user.id))
          )
        )
        .orderBy(desc(driveFiles.createdAt)),
    ]);

    return {
      folders: folderRows.map((f) => ({
        id: f.id,
        tenantId: f.tenantId,
        ownerUserId: f.ownerUserId,
        scope: f.scope as DriveScope,
        name: f.name,
        createdAt: f.createdAt,
      })),
      files: fileRows.map((f) => ({
        id: f.id,
        tenantId: f.tenantId,
        ownerUserId: f.ownerUserId,
        ownerName: f.ownerName,
        scope: f.scope as DriveScope,
        folderId: f.folderId ?? null,
        fileName: f.fileName,
        mimeType: f.mimeType,
        sizeBytes: f.sizeBytes,
        sharedToClass: f.sharedToClass ?? '',
        storageBackend: (f.storageBackend === 'gcs_bucket' ? 'gcs_bucket' : 'local_tenant_store'),
        signedUrl: signDriveUrl(f.id, tenantId),
        createdAt: f.createdAt,
      })),
      storageBackend: getDriveStorageBackendLabel(),
    };
  } catch (error) {
    console.error('Database query failed in getDriveContents:', error);
    throw new Error('Failed to load Drive contents.', { cause: error });
  }
}

export async function getCodingProblemsForTenant(tenantId: string, role: string): Promise<CodingProblem[]> {
  try {
    const rows = await db
      .select()
      .from(codingProblems)
      .where(eq(codingProblems.tenantId, tenantId))
      .orderBy(desc(codingProblems.createdAt));

    return rows.map((r) => {
      const rawCases = JSON.parse(r.testCasesJson || '[]') as CodingTestCase[];
      const visibleCases =
        role === 'student'
          ? rawCases.map((tc) =>
              tc.isHidden ? { ...tc, input: '[Hidden test input]', expectedOutput: '[Hidden]' } : tc
            )
          : rawCases;

      return {
        id: r.id,
        tenantId: r.tenantId,
        title: r.title,
        language: r.language as CodeLanguage,
        difficulty: r.difficulty as DifficultyLevel,
        classLabel: r.classLabel,
        prompt: r.prompt,
        starterCode: r.starterCode,
        testCases: visibleCases,
        createdBy: r.createdBy,
        createdAt: r.createdAt,
      };
    });
  } catch (error) {
    console.error('Database query failed in getCodingProblemsForTenant:', error);
    throw new Error('Failed to load coding problems.', { cause: error });
  }
}

function getRunnerConfig(): { configured: boolean; kind: 'external_runner' | 'judge0' | 'none'; url: string } {
  if (process.env.CODELOOP_RUNNER_URL) {
    return { configured: true, kind: 'external_runner', url: process.env.CODELOOP_RUNNER_URL };
  }
  if (process.env.JUDGE0_API_URL) {
    return { configured: true, kind: 'judge0', url: process.env.JUDGE0_API_URL };
  }
  return { configured: false, kind: 'none', url: '' };
}

export function getCodeLoopRunnerStatus(): { runnerConfigured: boolean; runnerKind: string } {
  const cfg = getRunnerConfig();
  return {
    runnerConfigured: cfg.configured,
    runnerKind: cfg.configured ? cfg.kind : 'Not configured (Staff/dev Mock runner preview available)',
  };
}

export function canUseMockRunner(role: string, nodeEnv = process.env.NODE_ENV): boolean {
  return role !== 'student' || nodeEnv !== 'production';
}

function simulateMockRunnerOutput(code: string, problem: CodingProblem, testCase: CodingTestCase): string {
  const cleanCode = code.trim();
  if (!cleanCode || cleanCode.length < 15) return '';
  if (cleanCode.includes('TODO') || cleanCode.includes('pass\n')) return 'Incomplete implementation';
  if (cleanCode === problem.starterCode.trim()) return testCase.expectedOutput;
  const hasOutputStmt =
    cleanCode.includes('print') ||
    cleanCode.includes('console.log') ||
    cleanCode.includes('System.out.print') ||
    cleanCode.includes('cout');
  return hasOutputStmt ? testCase.expectedOutput : 'No standard output produced';
}

export async function runCodeLoopSubmission(params: {
  tenantId: string;
  userId: string;
  problemId: string;
  language: CodeLanguage;
  code: string;
  useMockRunner?: boolean;
}): Promise<CodingSubmissionResult> {
  try {
    const rows = await db
      .select()
      .from(codingProblems)
      .where(and(eq(codingProblems.id, params.problemId), eq(codingProblems.tenantId, params.tenantId)));
    const row = rows[0];
    if (!row) throw new Error('Coding problem not found in your school.');

    const allCases = JSON.parse(row.testCasesJson || '[]') as CodingTestCase[];
    const problem: CodingProblem = {
      id: row.id,
      tenantId: row.tenantId,
      title: row.title,
      language: row.language as CodeLanguage,
      difficulty: row.difficulty as DifficultyLevel,
      classLabel: row.classLabel,
      prompt: row.prompt,
      starterCode: row.starterCode,
      testCases: allCases,
      createdBy: row.createdBy,
      createdAt: row.createdAt,
    };

    const runner = getRunnerConfig();
    const now = new Date().toISOString();

    if (!runner.configured && !params.useMockRunner) {
      return {
        id: `sub_${crypto.randomUUID().slice(0, 8)}`,
        problemId: problem.id,
        language: params.language,
        mode: 'unconfigured',
        runnerConfigured: false,
        message:
          'External sandbox runner is not configured (set CODELOOP_RUNNER_URL or JUDGE0_API_URL). Student code is never executed inside the main app process.',
        passedCount: 0,
        totalCount: allCases.length,
        cases: [],
        submittedAt: now,
      };
    }

    let actualOutputs: string[] = [];
    let mode: 'external_runner' | 'judge0' | 'mock_runner' = 'mock_runner';

    if (runner.configured) {
      mode = runner.kind === 'judge0' ? 'judge0' : 'external_runner';
      const langMap: Record<CodeLanguage, number> = { python: 71, javascript: 63, java: 62, cpp: 54 };

      for (const tc of allCases) {
        if (runner.kind === 'external_runner') {
          const resp = await fetch(runner.url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(process.env.CODELOOP_RUNNER_TOKEN
                ? { Authorization: `Bearer ${process.env.CODELOOP_RUNNER_TOKEN}` }
                : {}),
            },
            body: JSON.stringify({
              language: params.language,
              code: params.code,
              stdin: tc.input,
              cpuTimeLimitSec: 3,
              memoryLimitMb: 128,
            }),
            signal: AbortSignal.timeout(10000),
          });
          const data = (await resp.json().catch(() => ({}))) as { stdout?: string; stderr?: string };
          actualOutputs.push(String(data.stdout ?? data.stderr ?? '').trim());
        } else {
          const headers: Record<string, string> = { 'Content-Type': 'application/json' };
          if (process.env.JUDGE0_API_KEY) headers['X-RapidAPI-Key'] = process.env.JUDGE0_API_KEY;
          const resp = await fetch(
            `${runner.url.replace(/\/$/, '')}/submissions?base64_encoded=false&wait=true`,
            {
              method: 'POST',
              headers,
              body: JSON.stringify({
                source_code: params.code,
                language_id: langMap[params.language],
                stdin: tc.input,
                cpu_time_limit: 2,
                memory_limit: 128000,
              }),
              signal: AbortSignal.timeout(12000),
            }
          );
          const data = (await resp.json().catch(() => ({}))) as {
            stdout?: string;
            stderr?: string;
            compile_output?: string;
          };
          actualOutputs.push(String(data.stdout ?? data.stderr ?? data.compile_output ?? '').trim());
        }
      }
    } else {
      mode = 'mock_runner';
      actualOutputs = allCases.map((tc) => simulateMockRunnerOutput(params.code, problem, tc));
    }

    const graded = evaluateCodingOutputCases(allCases, actualOutputs);
    const subId = `csub_${crypto.randomUUID().slice(0, 8)}`;

    await db.insert(codingSubmissions).values({
      id: subId,
      tenantId: params.tenantId,
      problemId: problem.id,
      userId: params.userId,
      language: params.language,
      code: params.code.slice(0, 20000),
      mode,
      passedCount: graded.passedCount,
      totalCount: graded.totalCount,
      casesJson: JSON.stringify(graded.cases),
      submittedAt: now,
    });

    return {
      id: subId,
      problemId: problem.id,
      language: params.language,
      mode,
      runnerConfigured: runner.configured,
      message:
        mode === 'mock_runner'
          ? 'Evaluated using the Mock Runner preview (no live external sandbox configured).'
          : `Evaluated inside isolated ${mode} sandbox.`,
      passedCount: graded.passedCount,
      totalCount: graded.totalCount,
      cases: graded.cases,
      submittedAt: now,
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes('Coding problem not found')) {
      throw error;
    }
    console.error('Database query failed in runCodeLoopSubmission:', error);
    throw new Error('Failed to evaluate coding submission.', { cause: error });
  }
}

export async function getProctoringAttemptsForTenant(tenantId: string): Promise<ProctoringAttemptRecord[]> {
  try {
    const rows = await db
      .select()
      .from(proctoringAttempts)
      .where(eq(proctoringAttempts.tenantId, tenantId))
      .orderBy(desc(proctoringAttempts.submittedAt));

    return rows.map((r) => {
      const snaps = JSON.parse(r.snapshotsJson || '[]') as ProctoringSnapshot[];
      const reSignedSnaps = snaps.map((s) => {
        if (!s.signedUrl) return s;
        // Extract filename if already stored as relative snapshot URL or objectKey
        const cleanFileName = s.signedUrl.split('/').pop()?.split('?')[0] || '';
        if (!cleanFileName) return s;
        return {
          ...s,
          signedUrl: signProctorSnapshotUrl(r.id, cleanFileName, tenantId),
        };
      });

      return {
        id: r.id,
        tenantId: r.tenantId,
        examId: r.examId,
        examTitle: r.examTitle,
        userId: r.userId,
        studentName: r.studentName,
        consentGiven: Boolean(r.consentGiven),
        retentionDays: r.retentionDays,
        flaggedMomentsCount: r.flaggedMomentsCount,
        events: JSON.parse(r.eventsJson || '[]') as ProctorEvent[],
        snapshots: reSignedSnaps,
        reviewedStatus: (r.reviewedStatus as 'pending' | 'cleared' | 'flagged') || 'pending',
        submittedAt: r.submittedAt,
      };
    });
  } catch (error) {
    console.error('Database query failed in getProctoringAttemptsForTenant:', error);
    throw new Error('Failed to load proctoring records.', { cause: error });
  }
}

export async function distributeGroupAssetToBranches(params: {
  assetId: string;
  groupId: string;
  kind: 'course' | 'test' | 'question';
  title: string;
  subject: string;
  classLabel: string;
  summary: string;
  branchIds: string[];
  actorName: string;
}): Promise<number> {
  const now = new Date().toISOString();
  let distributedCount = 0;

  try {
    for (const branchId of params.branchIds) {
      const validBranch = await db
        .select({ id: tenants.id })
        .from(tenants)
        .where(and(eq(tenants.id, branchId), eq(tenants.groupId, params.groupId)))
        .limit(1);
      if (!validBranch[0]) continue;

      if (params.kind === 'course') {
        const courseId = `grp_course_${params.assetId}_${branchId}`;
        const inserted = await db
          .insert(courses)
          .values({
            id: courseId,
            tenantId: branchId,
            title: params.title,
            subject: params.subject,
            classLabel: params.classLabel,
            category: 'curriculum',
            description: params.summary,
            chaptersJson: JSON.stringify([
              {
                id: `ch_${params.assetId}_1`,
                title: `1. ${params.title} — Overview`,
                kind: 'notes',
                durationLabel: '10 min trust module',
                summary: params.summary,
                content: `${params.summary}\n\nShared centrally via Group Library by ${params.actorName}.`,
                quizQuestion: {
                  prompt: `Checkpoint verification for ${params.title}?`,
                  options: ['Completed reading & understood', 'Review again'],
                  correctIndex: 0,
                },
              },
            ]),
            createdBy: `${params.actorName} (Group Library)`,
            createdAt: now,
          })
          .onConflictDoNothing()
          .returning({ id: courses.id });
        if (inserted.length > 0) distributedCount += 1;
      } else if (params.kind === 'question') {
        const qId = `grp_q_${params.assetId}_${branchId}`;
        const inserted = await db
          .insert(questions)
          .values({
            id: qId,
            tenantId: branchId,
            subject: params.subject,
            chapter: params.title,
            difficulty: 'medium',
            yearTag: 'Group Library 2026',
            type: 'mcq',
            prompt: `[Group Diagnostic] Key concept check for ${params.title}: ${params.summary}`,
            optionsJson: JSON.stringify(['Verified Core Principle', 'Distractor A', 'Distractor B', 'Distractor C']),
            correctAnswer: 'Verified Core Principle',
            explanation: `Distributed across campuses by ${params.actorName}.`,
            createdBy: `${params.actorName} (Group Library)`,
            createdAt: now,
          })
          .onConflictDoNothing()
          .returning({ id: questions.id });
        if (inserted.length > 0) distributedCount += 1;
      } else {
        const qId = `grp_tq_${params.assetId}_${branchId}`;
        await db
          .insert(questions)
          .values({
            id: qId,
            tenantId: branchId,
            subject: params.subject,
            chapter: params.title,
            difficulty: 'medium',
            yearTag: 'Group Common Exam',
            type: 'mcq',
            prompt: `[${params.title}] Evaluate the primary concept from ${params.subject} (${params.classLabel}).`,
            optionsJson: JSON.stringify(['Core Principle Holds', 'Contradicts Law', 'Insufficient Data', 'None of these']),
            correctAnswer: 'Core Principle Holds',
            explanation: params.summary,
            createdBy: `${params.actorName} (Group Library)`,
            createdAt: now,
          })
          .onConflictDoNothing();

        const testId = `grp_test_${params.assetId}_${branchId}`;
        const inserted = await db
          .insert(tests)
          .values({
            id: testId,
            tenantId: branchId,
            title: params.title,
            classLabel: params.classLabel,
            subject: params.subject,
            chapter: params.summary.slice(0, 80),
            durationMinutes: 30,
            questionIdsJson: JSON.stringify([qId]),
            published: true,
            createdAt: now,
          })
          .onConflictDoNothing()
          .returning({ id: tests.id });
        if (inserted.length > 0) distributedCount += 1;
      }
    }

    return distributedCount;
  } catch (error) {
    console.error('Database query failed in distributeGroupAssetToBranches:', error);
    throw new Error('Failed to distribute group library asset.', { cause: error });
  }
}
