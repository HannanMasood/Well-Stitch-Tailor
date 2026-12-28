import { doc, getDoc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from './firebase';
import { addDaysISO, DEFAULT_SHOP_SETTINGS } from './format';

/**
 * Explicitly triggered by the user from an empty state or Settings.
 * Seeds a compact starter dataset (<= 6 docs per collection) for testing workflows.
 * Safe to re-run: skips documents that already exist and never sends `id` inside doc bodies.
 */
export async function seedAtelierStarterData(): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in required to load starter records.');

  const now = serverTimestamp();

  // Check parent documents so re-running never triggers an update violating createdAt immutability
  const settingsRef = doc(db, 'settings', 'shop');
  const settingsExists = (await getDoc(settingsRef)).exists();

  const customers = [
      {
        id: 'cust_tariq_mahmood',
        name: 'Tariq Mahmood Siddiqui',
        phone: '+92 300 8214490',
        whatsapp: '+92 300 8214490',
        cnic: '42301-4491028-5',
        address: 'Clifton Block 4, Karachi',
        notes: 'Prefers soft fusing on collar ban. Regular Eid client.',
        isVip: true,
        totalOrders: 2,
        lifetimeSpend: 16200,
        pendingBalance: 4200,
      },
      {
        id: 'cust_bilal_qureshi',
        name: 'Bilal Ahmed Qureshi',
        phone: '+92 321 2098744',
        whatsapp: '+92 321 2098744',
        cnic: '42201-8832104-1',
        address: 'PECHS Block 6, Karachi',
        notes: 'Likes slightly tapered shalwar with 7" paincha.',
        isVip: true,
        totalOrders: 1,
        lifetimeSpend: 9400,
        pendingBalance: 0,
      },
      {
        id: 'cust_salman_raza',
        name: 'Salman Raza Khan',
        phone: '+92 333 3490122',
        whatsapp: '+92 333 3490122',
        cnic: '',
        address: 'DHA Phase 6, Karachi',
        notes: 'Brings own Boski cloth from Zainab Market.',
        isVip: false,
        totalOrders: 1,
        lifetimeSpend: 3800,
        pendingBalance: 1800,
      },
      {
        id: 'cust_kamran_sheikh',
        name: 'Kamran Sheikh',
        phone: '+92 345 2290188',
        whatsapp: '+92 345 2290188',
        cnic: '',
        address: 'Gulshan-e-Iqbal Block 13D',
        notes: 'Corporate wash & wear sets, hidden front pocket.',
        isVip: false,
        totalOrders: 1,
        lifetimeSpend: 5600,
        pendingBalance: 5600,
      },
    ];

  // Batch 1: settings, customers, expenses (no parent-existence dependencies)
  const batch1 = writeBatch(db);
  let batch1Count = 0;

  if (!settingsExists) {
    batch1.set(settingsRef, {
      ...DEFAULT_SHOP_SETTINGS,
      updatedBy: uid,
      updatedAt: now,
    });
    batch1Count += 1;
  }

  for (const c of customers) {
    const ref = doc(db, 'customers', c.id);
    if (!(await getDoc(ref)).exists()) {
      batch1.set(ref, {
        name: c.name,
        phone: c.phone,
        whatsapp: c.whatsapp,
        cnic: c.cnic,
        address: c.address,
        notes: c.notes,
        isVip: c.isVip,
        totalOrders: c.totalOrders,
        lifetimeSpend: c.lifetimeSpend,
        pendingBalance: c.pendingBalance,
        createdBy: uid,
        createdAt: now,
        updatedAt: now,
      });
      batch1Count += 1;
    }
  }

  // Expenses (4) — defined before Batch 1 commit so all independent writes go together
  const expenses = [
    {
      id: 'exp_karigar_01',
      date: addDaysISO(-2),
      category: 'Master / Karigar Wages',
      amount: 42000,
      paidBy: 'Shop Owner',
      notes: 'Weekly karigar stitching payout (3 craftsmen).',
      billPhotoUrl: '',
    },
    {
      id: 'exp_trims_01',
      date: addDaysISO(-5),
      category: 'Threads / Buttons / Canvas',
      amount: 11800,
      paidBy: 'Ustad Rasheed',
      notes: 'German fusing canvas, horn buttons, mercerized thread cones.',
      billPhotoUrl: '',
    },
    {
      id: 'exp_utility_01',
      date: addDaysISO(-8),
      category: 'Electricity / Utility',
      amount: 18400,
      paidBy: 'Shop Owner',
      notes: 'K-Electric monthly commercial meter bill.',
      billPhotoUrl: '',
    },
    {
      id: 'exp_pack_01',
      date: addDaysISO(-11),
      category: 'Packaging',
      amount: 6500,
      paidBy: 'Shop Owner',
      notes: 'Branded ivory cotton suit bags and woven hang tags.',
      billPhotoUrl: '',
    },
  ];

  for (const e of expenses) {
    const ref = doc(db, 'expenses', e.id);
    if (!(await getDoc(ref)).exists()) {
      const { id: _id, ...expenseData } = e;
      batch1.set(ref, {
        ...expenseData,
        createdBy: uid,
        createdAt: now,
        updatedAt: now,
      });
      batch1Count += 1;
    }
  }

  if (batch1Count > 0) {
    try {
      await batch1.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'batch_seed');
    }
  }

  // Batch 2: fabric intakes, measurements, and orders (parent customers now committed)
  const batch2 = writeBatch(db);
  let batch2Count = 0;

  const fi1Ref = doc(db, 'customers', 'cust_tariq_mahmood', 'fabricIntakes', 'fi_boski_01');
  if (!(await getDoc(fi1Ref)).exists()) {
    batch2.set(fi1Ref, {
      customerId: 'cust_tariq_mahmood',
      fabricType: 'Boski',
      metersReceived: 4.5,
      unit: 'meters',
      color: 'Warm Ivory Cream',
      defectNotes: 'Clean selvedge, pre-shrunk by client.',
      photoUrl: '/src/assets/images/fabric_boski_ivory_1798184841996.jpg',
      status: 'Assigned to Order',
      receivedDate: addDaysISO(-6),
      createdBy: uid,
      createdAt: now,
      updatedAt: now,
    });
    batch2Count += 1;
  }

  const fi2Ref = doc(db, 'customers', 'cust_salman_raza', 'fabricIntakes', 'fi_ww_01');
  if (!(await getDoc(fi2Ref)).exists()) {
    batch2.set(fi2Ref, {
      customerId: 'cust_salman_raza',
      fabricType: 'Wash & Wear',
      metersReceived: 4.25,
      unit: 'meters',
      color: 'Slate Charcoal',
      defectNotes: 'Minor chalk mark at edge (will trim).',
      photoUrl: '/src/assets/images/fabric_charcoal_suiting_1798184841995.jpg',
      status: 'In Storage',
      receivedDate: addDaysISO(-3),
      createdBy: uid,
      createdAt: now,
      updatedAt: now,
    });
    batch2Count += 1;
  }

  // 4. Measurement Profiles (3)
  const meas1Ref = doc(db, 'measurements', 'meas_tariq_v2');
  if (!(await getDoc(meas1Ref)).exists()) {
    batch2.set(meas1Ref, {
      customerId: 'cust_tariq_mahmood',
      customerName: 'Tariq Mahmood Siddiqui',
      label: 'Eid / Formal',
      version: 2,
      measuredDate: addDaysISO(-20),
      unit: 'in',
      isActive: true,
      kameez: {
        length: '42',
        chest: '43',
        waist: '41',
        hip: '44',
        shoulder: '19.5',
        sleeveLength: '25',
        cuff: '9.5',
        bicep: '16',
        collarBan: '16.5',
        neckDepth: '2.5',
        frontPocket: 'Hidden (No Flap)',
        sidePocket: 'Both Sides',
        backPocket: 'None',
        damanStyle: 'Round',
      },
      shalwar: {
        length: '40.5',
        waist: '38',
        paincha: '7.5',
        thigh: '26',
        style: 'Shalwar',
      },
      stitchingNotes: {
        collarStyle: 'Round Ban (Half Collar, 1.25")',
        placket: 'French Patti, 12.5" length',
        buttons: 'Antique Brass / Smoked Horn',
        embroidery: 'Subtle tone-on-tone silk resham on collar',
        cuttingMasterNotes: 'Leave 1" ease in chest; soft buckram fusing.',
      },
      createdBy: uid,
      createdAt: now,
      updatedAt: now,
    });
    batch2Count += 1;
  }

  const meas2Ref = doc(db, 'measurements', 'meas_bilal_v1');
  if (!(await getDoc(meas2Ref)).exists()) {
    batch2.set(meas2Ref, {
      customerId: 'cust_bilal_qureshi',
      customerName: 'Bilal Ahmed Qureshi',
      label: 'Wedding Fit',
      version: 1,
      measuredDate: addDaysISO(-14),
      unit: 'in',
      isActive: true,
      kameez: {
        length: '40.5',
        chest: '40',
        waist: '37',
        hip: '41',
        shoulder: '18.5',
        sleeveLength: '24.5',
        cuff: '9',
        bicep: '15',
        collarBan: '15.5',
        neckDepth: '2.25',
        frontPocket: 'Single Welt',
        sidePocket: 'Right Only',
        backPocket: 'None',
        damanStyle: 'Straight',
      },
      shalwar: {
        length: '39.5',
        waist: '34',
        paincha: '7',
        thigh: '24.5',
        style: 'Trouser',
      },
      stitchingNotes: {
        collarStyle: 'Sherwani Collar (1.5")',
        placket: 'Concealed button placket',
        buttons: 'Matte mother-of-pearl',
        embroidery: 'Fine hand-pick stitch along placket edge',
        cuttingMasterNotes: 'Slim silhouette, straight chauk 9.5".',
      },
      createdBy: uid,
      createdAt: now,
      updatedAt: now,
    });
    batch2Count += 1;
  }

  const meas3Ref = doc(db, 'measurements', 'meas_salman_v1');
  if (!(await getDoc(meas3Ref)).exists()) {
    batch2.set(meas3Ref, {
      customerId: 'cust_salman_raza',
      customerName: 'Salman Raza Khan',
      label: 'Regular Daily',
      version: 1,
      measuredDate: addDaysISO(-35),
      unit: 'in',
      isActive: true,
      kameez: {
        length: '41',
        chest: '42',
        waist: '40',
        hip: '43',
        shoulder: '19',
        sleeveLength: '24',
        cuff: '9.5',
        bicep: '15.5',
        collarBan: '16',
        neckDepth: '2.5',
        frontPocket: 'Standard Patch',
        sidePocket: 'Both Sides',
        backPocket: 'None',
        damanStyle: 'Round',
      },
      shalwar: {
        length: '40',
        waist: '36',
        paincha: '8',
        thigh: '25.5',
        style: 'Shalwar',
      },
      stitchingNotes: {
        collarStyle: 'Classic Shirt Collar',
        placket: 'Exposed patti, 12"',
        buttons: 'Charcoal horn buttons',
        embroidery: 'None',
        cuttingMasterNotes: 'Double stitch inner seams for wash durability.',
      },
      createdBy: uid,
      createdAt: now,
      updatedAt: now,
    });
    batch2Count += 1;
  }

  // 5. Orders (5)
    const orders = [
      {
        id: 'ord_wst_001',
        orderNumber: 'WST-2612-001',
        customerId: 'cust_tariq_mahmood',
        customerName: 'Tariq Mahmood Siddiqui',
        customerPhone: '+92 300 8214490',
        measurementId: 'meas_tariq_v2',
        measurementLabel: 'Eid / Formal v2',
        category: 'Eid / Formal',
        fabricType: 'Boski',
        fabricColor: 'Warm Ivory Cream',
        fabricMeters: 4.5,
        suitCount: 2,
        status: 'Finishing / Ironing',
        stitchingCharges: 8400,
        extraCharges: 1800,
        discount: 0,
        totalAmount: 10200,
        advancePaid: 6000,
        remainingBalance: 4200,
        paymentStatus: 'Partial',
        paymentMethod: 'Bank Transfer',
        orderDate: addDaysISO(-6),
        deliveryDate: addDaysISO(2),
        assignedMaster: 'Ustad Rasheed',
        notes: 'Silk thread detail on ban; wrap in cotton garment bag.',
        fabricPhotoUrl: '/src/assets/images/fabric_boski_ivory_1798184841996.jpg',
        referencePhotoUrl: '',
      },
      {
        id: 'ord_wst_002',
        orderNumber: 'WST-2612-002',
        customerId: 'cust_bilal_qureshi',
        customerName: 'Bilal Ahmed Qureshi',
        customerPhone: '+92 321 2098744',
        measurementId: 'meas_bilal_v1',
        measurementLabel: 'Wedding Fit v1',
        category: 'Wedding',
        fabricType: 'Cotton',
        fabricColor: 'Pearl White',
        fabricMeters: 4.5,
        suitCount: 1,
        status: 'Ready for Pickup',
        stitchingCharges: 8500,
        extraCharges: 900,
        discount: 0,
        totalAmount: 9400,
        advancePaid: 9400,
        remainingBalance: 0,
        paymentStatus: 'Paid',
        paymentMethod: 'JazzCash',
        orderDate: addDaysISO(-10),
        deliveryDate: addDaysISO(0),
        assignedMaster: 'Ustad Naeem',
        notes: 'Trial approved. Steam press before pickup.',
        fabricPhotoUrl: '',
        referencePhotoUrl: '',
      },
      {
        id: 'ord_wst_003',
        orderNumber: 'WST-2612-003',
        customerId: 'cust_salman_raza',
        customerName: 'Salman Raza Khan',
        customerPhone: '+92 333 3490122',
        measurementId: 'meas_salman_v1',
        measurementLabel: 'Regular Daily v1',
        category: 'Daily Wear',
        fabricType: 'Wash & Wear',
        fabricColor: 'Slate Charcoal',
        fabricMeters: 4.25,
        suitCount: 1,
        status: 'Stitching',
        stitchingCharges: 2800,
        extraCharges: 1000,
        discount: 0,
        totalAmount: 3800,
        advancePaid: 2000,
        remainingBalance: 1800,
        paymentStatus: 'Partial',
        paymentMethod: 'Cash',
        orderDate: addDaysISO(-3),
        deliveryDate: addDaysISO(4),
        assignedMaster: 'Master Faisal',
        notes: 'Double stitching on shoulder and sleeves.',
        fabricPhotoUrl: '/src/assets/images/fabric_charcoal_suiting_1798184841995.jpg',
        referencePhotoUrl: '',
      },
      {
        id: 'ord_wst_004',
        orderNumber: 'WST-2612-004',
        customerId: 'cust_kamran_sheikh',
        customerName: 'Kamran Sheikh',
        customerPhone: '+92 345 2290188',
        measurementId: '',
        measurementLabel: '',
        category: 'Daily Wear',
        fabricType: 'Latha',
        fabricColor: 'Off-White',
        fabricMeters: 8.5,
        suitCount: 2,
        status: 'Cutting',
        stitchingCharges: 5600,
        extraCharges: 0,
        discount: 0,
        totalAmount: 5600,
        advancePaid: 0,
        remainingBalance: 5600,
        paymentStatus: 'Unpaid',
        paymentMethod: 'Cash',
        orderDate: addDaysISO(-1),
        deliveryDate: addDaysISO(7),
        assignedMaster: 'Ustad Rasheed',
        notes: 'Confirm sleeve length before sewing cuffs.',
        fabricPhotoUrl: '',
        referencePhotoUrl: '',
      },
      {
        id: 'ord_wst_005',
        orderNumber: 'WST-2612-005',
        customerId: 'cust_tariq_mahmood',
        customerName: 'Tariq Mahmood Siddiqui',
        customerPhone: '+92 300 8214490',
        measurementId: 'meas_tariq_v2',
        measurementLabel: 'Eid / Formal v2',
        category: 'Kurta Pajama',
        fabricType: 'Lawn',
        fabricColor: 'Sandstone Beige',
        fabricMeters: 4.5,
        suitCount: 1,
        status: 'Delivered / Returned',
        stitchingCharges: 5200,
        extraCharges: 800,
        discount: 0,
        totalAmount: 6000,
        advancePaid: 6000,
        remainingBalance: 0,
        paymentStatus: 'Paid',
        paymentMethod: 'Easypaisa',
        orderDate: addDaysISO(-18),
        deliveryDate: addDaysISO(-9),
        assignedMaster: 'Ustad Naeem',
        notes: 'Delivered and verified fit.',
        fabricPhotoUrl: '',
        referencePhotoUrl: '',
      },
    ];

  for (const o of orders) {
    const ref = doc(db, 'orders', o.id);
    if (!(await getDoc(ref)).exists()) {
      const { id: _id, ...orderData } = o;
      batch2.set(ref, {
        ...orderData,
        createdBy: uid,
        createdAt: now,
        updatedAt: now,
      });
      batch2Count += 1;
    }
  }

  if (batch2Count > 0) {
    try {
      await batch2.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'batch_seed');
    }
  }
}
