import {
  AppSettings,
  AvailabilityBlock,
  Client,
  Instructor,
  InstructorNotice,
  Lesson,
  MeetingLocation,
  PayrollAdjustment,
  SkiSchoolDatabaseState,
} from '../types/skiSchool';
import { addDays, formatDateISO } from '../utils/scheduling';

/**
 * Generates realistic pre-populated Ski With Ease Demo Mode data anchored to today's date.
 * Meeting point locations and core team names (Glenn Wellesley, Roberto, Oli, Lorna)
 * reflect verified Ski With Ease operational structure (Portes du Soleil & Méribel).
 * Contact details, bookings, and sample client profiles are illustrative demo records.
 */
export function createDemoSeedData(): SkiSchoolDatabaseState {
  const today = formatDateISO(new Date());
  const y1 = addDays(today, -1);
  const y2 = addDays(today, -2);
  const d1 = addDays(today, 1);
  const d2 = addDays(today, 2);
  const d3 = addDays(today, 3);
  const d4 = addDays(today, 4);
  const d5 = addDays(today, 5);
  const d6 = addDays(today, 6);
  const weekDates = [today, d1, d2, d3, d4, d5, d6];

  const nowIso = new Date().toISOString();
  const twoHoursAgoIso = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
  const fiveHoursAgoIso = new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString();
  const yesterdayIso = new Date(Date.now() - 26 * 60 * 60 * 1000).toISOString();

  const locations: MeetingLocation[] = [
    {
      LocationID: 'LOC-PLENEY',
      Name: 'Pleney Telecabine Top',
      ResortArea: 'Morzine',
      PinColor: '#0284C7',
      GPS_Coordinates: '46.1731, 6.6974',
      Description:
        'Top of Morzine Pleney Telecabine. Exit onto the snow and look toward the large restaurant seating terrace to your right — instructors line up in green & blue uniforms.',
    },
    {
      LocationID: 'LOC-CHAVANNES',
      Name: 'Chavannes Telecabine Top',
      ResortArea: 'Les Gets',
      PinColor: '#DC2626',
      GPS_Coordinates: '46.1476, 6.6788',
      Description:
        'Top of the Chavannes Red Gondola. Cross the bridge onto the snow toward Yeti Restaurant; wait in front of the ski racks by the front seating terrace.',
    },
    {
      LocationID: 'LOC-ARDENT',
      Name: 'Ardent Telecabine Top',
      ResortArea: 'Avoriaz · Les Lindarets',
      PinColor: '#059669',
      GPS_Coordinates: '46.2089, 6.7662',
      Description:
        'Top of the Ardent Telecabine in Les Lindarets bowl. Stand right in front of the large piste map immediately to your left as you exit.',
    },
    {
      LocationID: 'LOC-PRODAINS',
      Name: 'Prodains Express Top',
      ResortArea: 'Avoriaz',
      PinColor: '#D97706',
      GPS_Coordinates: '46.1912, 6.7715',
      Description:
        'Top of the Prodains Express Telecabine. Meet centrally on the snow plaza, clearly visible from the lift pass office, bars, and restrooms.',
    },
    {
      LocationID: 'LOC-YETI',
      Name: 'Yeti Restaurant Entrance',
      ResortArea: 'Les Gets · Chavannes',
      PinColor: '#7C3AED',
      GPS_Coordinates: '46.1469, 6.6796',
      Description:
        'On the snow directly beside the main entrance to the Yeti Restaurant outdoor sun terrace.',
    },
    {
      LocationID: 'LOC-RHODOS',
      Name: 'Rhodos Gondola Base',
      ResortArea: 'Méribel Centre · La Chaudanne',
      PinColor: '#0F766E',
      GPS_Coordinates: '45.3965, 6.5656',
      Description:
        'Bottom of the Rhodos Gondola on the La Chaudanne snow-front, adjacent to the main ski school meeting row.',
    },
  ];

  const instructors: Instructor[] = [
    {
      InstructorID: 'INS-GLENN',
      Name: 'Glenn Wellesley',
      Phone: '+33 6 00 11 22 01',
      Email: 'glenn.demo@skiwithskis.example',
      Role: 'Lead Instructor',
      Languages: 'English, French',
      Certifications: 'BASI ISTD · French Equivalence · Biomechanics Specialist',
      ColorCode: '#0284C7',
      HourlyRateEUR: 65,
    },
    {
      InstructorID: 'INS-ROBERTO',
      Name: 'Roberto',
      Phone: '+33 6 00 11 22 02',
      Email: 'roberto.demo@skiwithskis.example',
      Role: 'Instructor',
      Languages: 'English, Italian, French',
      Certifications: 'ISIA Level 4 · Performance & Carving Coach',
      ColorCode: '#059669',
      HourlyRateEUR: 58,
    },
    {
      InstructorID: 'INS-OLI',
      Name: 'Oli',
      Phone: '+33 6 00 11 22 03',
      Email: 'oli.demo@skiwithskis.example',
      Role: 'Instructor',
      Languages: 'English, German',
      Certifications: 'BASI Level 3 ISIA · Nervous Skiers & Family Specialist',
      ColorCode: '#D97706',
      HourlyRateEUR: 52,
    },
    {
      InstructorID: 'INS-SOPHIE',
      Name: 'Sophie Laurent (Demo)',
      Phone: '+33 6 00 11 22 04',
      Email: 'sophie.demo@skiwithskis.example',
      Role: 'Instructor',
      Languages: 'English, French, Spanish',
      Certifications: 'ENSA DE · Mountain Safety & Off-Piste Guiding',
      ColorCode: '#DC2626',
      HourlyRateEUR: 62,
    },
    {
      InstructorID: 'INS-LORNA',
      Name: 'Lorna',
      Phone: '+33 6 00 11 22 00',
      Email: 'bookings.demo@skiwithskis.example',
      Role: 'Manager',
      Languages: 'English, French',
      Certifications: 'Operations & Client Dispatch Lead',
      ColorCode: '#7C3AED',
      HourlyRateEUR: 0,
    },
  ];

  const clients: Client[] = [
    {
      ClientID: 'CLI-001',
      Name: 'Charlotte & Tom Bennett',
      Phone: '+44 7700 900101',
      WhatsApp: '+44 7700 900101',
      Email: 'charlotte.bennett@example.com',
      SkillLevel: 3,
      AgeGroup: 'Adult',
      EquipmentNotes: 'Own boots; renting All-Mountain skis from Doorstep Skis Morzine.',
      GeneralNotes:
        'Charlotte feels nervous on icy red pitches — responds brilliantly to low-effort biomechanical cues. Tom wants parallel flow drills.',
    },
    {
      ClientID: 'CLI-002',
      Name: 'Oliver Hayes (Age 9)',
      Phone: '+44 7700 900202',
      WhatsApp: '+44 7700 900202',
      Email: 'sarah.hayes@example.com',
      SkillLevel: 2,
      AgeGroup: 'Child',
      EquipmentNotes: 'Helmet with green goggle strap. Needs help loading fast chairlifts.',
      GeneralNotes:
        'Parent contact: Sarah Hayes. Energetic snowplough skier ready for first blue runs down Chavannes. Mild peanut allergy (EpiPen in backpack).',
    },
    {
      ClientID: 'CLI-003',
      Name: 'Marcus Vance',
      Phone: '+44 7700 900303',
      WhatsApp: '+44 7700 900303',
      Email: 'm.vance@example.com',
      SkillLevel: 5,
      AgeGroup: 'Adult',
      EquipmentNotes: '102mm freeride skis, full avalanche transceiver/shovel/probe pack.',
      GeneralNotes:
        'Booked full-mountain Avoriaz & Swiss Wall ridge exploration. Strong skier wanting steeps and off-piste line selection.',
    },
    {
      ClientID: 'CLI-004',
      Name: 'Hannah & Lucas Meyer',
      Phone: '+49 170 5550104',
      WhatsApp: '+49 170 5550104',
      Email: 'hannah.meyer@example.de',
      SkillLevel: 1,
      AgeGroup: 'Adult',
      EquipmentNotes: 'First-time boot fitting at 08:30 — allow 5 min buffer at meeting point.',
      GeneralNotes:
        'Complete first-timers, speak English & German. Goal: confident green runs by Thursday.',
    },
    {
      ClientID: 'CLI-005',
      Name: 'Chloe & Sam Patel (Teens)',
      Phone: '+44 7700 900505',
      WhatsApp: '+44 7700 900505',
      Email: 'priya.patel@example.com',
      SkillLevel: 4,
      AgeGroup: 'Teen',
      EquipmentNotes: 'Twin-tip skis, both wear back protectors.',
      GeneralNotes:
        'Ages 14 & 16. Confident on reds, eager to improve dynamic carving and short turns on steeper terrain.',
    },
    {
      ClientID: 'CLI-006',
      Name: 'Dr. Claire Novak',
      Phone: '+386 41 555 606',
      WhatsApp: '+386 41 555 606',
      Email: 'claire.novak@example.si',
      SkillLevel: 3,
      AgeGroup: 'Adult',
      EquipmentNotes: 'Custom-moulded boots, 160cm piste carvers.',
      GeneralNotes:
        'Returning skier after 3 seasons off following knee recovery — prioritize smooth, low-impact turns and fatigue management.',
    },
    {
      ClientID: 'CLI-007',
      Name: 'The Davies Family (4 pax)',
      Phone: '+44 7700 900707',
      WhatsApp: '+44 7700 900707',
      Email: 'gareth.davies@example.com',
      SkillLevel: 2,
      AgeGroup: 'Child',
      EquipmentNotes: '2 adults + 2 kids (ages 7 & 10). Kids carry ski passes in left sleeve.',
      GeneralNotes:
        'Fun family progression session around Les Gets bowl; stopping near Yeti Restaurant for lunch afterward.',
    },
    {
      ClientID: 'CLI-008',
      Name: 'James Thornton',
      Phone: '+44 7700 900808',
      WhatsApp: '+44 7700 900808',
      Email: 'j.thornton@example.com',
      SkillLevel: 4,
      AgeGroup: 'Adult',
      EquipmentNotes: 'Performance slalom skis. Prefers early morning corduroy.',
      GeneralNotes:
        'Wants focused video feedback on edge angulation and early weight transfer.',
    },
  ];

  // Open availability across the 7-day horizon with realistic variations
  const availability: AvailabilityBlock[] = [];
  let availCounter = 1;
  const activeInstructors = ['INS-GLENN', 'INS-ROBERTO', 'INS-OLI', 'INS-SOPHIE'];

  weekDates.forEach((date, dayIdx) => {
    activeInstructors.forEach((instId) => {
      // Oli takes a midday lunch block today & day 2 (09:00-12:30 and 14:00-16:30) so managers see strict blocking
      if (instId === 'INS-OLI' && (dayIdx === 0 || dayIdx === 2)) {
        availability.push({
          AvailID: `AVL-${String(availCounter++).padStart(3, '0')}`,
          InstructorID: instId,
          Date: date,
          StartTime: '09:00',
          EndTime: '12:30',
          IsAvailable: true,
        });
        availability.push({
          AvailID: `AVL-${String(availCounter++).padStart(3, '0')}`,
          InstructorID: instId,
          Date: date,
          StartTime: '14:00',
          EndTime: '16:30',
          IsAvailable: true,
        });
        return;
      }

      // Sophie has Day 3 off (demonstrates completely blocked day)
      if (instId === 'INS-SOPHIE' && dayIdx === 3) {
        return;
      }

      // Roberto starts at 08:30 for early corduroy lessons
      const startTime = instId === 'INS-ROBERTO' ? '08:30' : '09:00';
      const endTime = instId === 'INS-GLENN' ? '16:30' : '16:00';

      availability.push({
        AvailID: `AVL-${String(availCounter++).padStart(3, '0')}`,
        InstructorID: instId,
        Date: date,
        StartTime: startTime,
        EndTime: endTime,
        IsAvailable: true,
      });
    });
  });

  const lessons: Lesson[] = [
    // --- TODAY: GLENN WELLESLEY (Multi-location day with 1 tight 0-min transfer & recent handover alert!) ---
    {
      LessonID: 'LES-101',
      Date: today,
      StartTime: '09:00',
      EndTime: '12:00',
      InstructorID: 'INS-GLENN',
      ClientID: 'CLI-001',
      LocationID: 'LOC-PLENEY',
      Status: 'Scheduled',
      LessonType: 'Private 1-to-1',
      Notes: 'Day 1 of 3-day progression. Focus on relaxed stance and pressure control on blue Piste B.',
      SeriesID: 'SER-BENNETT',
      UpdatedAt: twoHoursAgoIso,
      ModifiedByManagerAt: twoHoursAgoIso,
      LastChangeSummary: 'Lorna moved meeting point to Pleney Telecabine Top (easier chalet bus drop-off).',
    },
    {
      LessonID: 'LES-102',
      Date: today,
      StartTime: '12:30',
      EndTime: '14:30',
      InstructorID: 'INS-GLENN',
      ClientID: 'CLI-002',
      LocationID: 'LOC-CHAVANNES',
      Status: 'Scheduled',
      LessonType: 'Private 1-to-1',
      Notes: 'Meet mom Sarah by the red gondola ski racks. Practice chairlift loading with foot rest.',
      UpdatedAt: yesterdayIso,
    },
    {
      LessonID: 'LES-103',
      Date: today,
      StartTime: '14:30',
      EndTime: '16:30',
      InstructorID: 'INS-GLENN',
      ClientID: 'CLI-007',
      LocationID: 'LOC-YETI',
      Status: 'Scheduled',
      LessonType: 'Family Private',
      Notes: '0-min transfer right next door at Yeti Restaurant entrance after Oliver finishes at Chavannes.',
      UpdatedAt: fiveHoursAgoIso,
      ModifiedByManagerAt: fiveHoursAgoIso,
      LastChangeSummary: 'Lorna added 1 extra child (age 7) to Davies family booking.',
    },

    // --- TODAY: ROBERTO ---
    {
      LessonID: 'LES-104',
      Date: today,
      StartTime: '08:30',
      EndTime: '11:30',
      InstructorID: 'INS-ROBERTO',
      ClientID: 'CLI-008',
      LocationID: 'LOC-PRODAINS',
      Status: 'Scheduled',
      LessonType: 'Technical Clinic',
      Notes: 'Early corduroy carving session. Record 2 short clips on Prodains blue & Jean Vuarnet.',
      UpdatedAt: yesterdayIso,
    },
    {
      LessonID: 'LES-105',
      Date: today,
      StartTime: '13:00',
      EndTime: '16:00',
      InstructorID: 'INS-ROBERTO',
      ClientID: 'CLI-005',
      LocationID: 'LOC-ARDENT',
      Status: 'Scheduled',
      LessonType: 'Small Group Private',
      Notes: 'Teen carving & mogul intro in Lindarets bowl.',
      SeriesID: 'SER-PATEL',
      UpdatedAt: twoHoursAgoIso,
      ModifiedByManagerAt: twoHoursAgoIso,
      LastChangeSummary: 'Reassigned start time from 13:30 to 13:00 per parent WhatsApp.',
    },

    // --- TODAY: OLI ---
    {
      LessonID: 'LES-106',
      Date: today,
      StartTime: '09:00',
      EndTime: '12:00',
      InstructorID: 'INS-OLI',
      ClientID: 'CLI-004',
      LocationID: 'LOC-PLENEY',
      Status: 'Scheduled',
      LessonType: 'Private 1-to-1',
      Notes: 'First-timer magic carpet & gentle snowplough glide. Speak German/English as comfortable.',
      SeriesID: 'SER-MEYER',
      UpdatedAt: yesterdayIso,
    },
    {
      LessonID: 'LES-107',
      Date: today,
      StartTime: '14:00',
      EndTime: '16:00',
      InstructorID: 'INS-OLI',
      ClientID: 'CLI-006',
      LocationID: 'LOC-CHAVANNES',
      Status: 'Scheduled',
      LessonType: 'Private 1-to-1',
      Notes: 'Confidence rebuild after knee recovery; smooth wide turns on groomed blues.',
      UpdatedAt: nowIso,
    },

    // --- TODAY: SOPHIE ---
    {
      LessonID: 'LES-108',
      Date: today,
      StartTime: '09:30',
      EndTime: '13:00',
      InstructorID: 'INS-SOPHIE',
      ClientID: 'CLI-003',
      LocationID: 'LOC-ARDENT',
      Status: 'Scheduled',
      LessonType: 'Off-Piste Guiding',
      Notes: 'Transceiver check at Ardent map before riding Mossettes lift. Check avalanche bulletin first.',
      UpdatedAt: yesterdayIso,
    },

    // --- MULTI-DAY CONTINUATIONS (Day +1 & Day +2) ---
    {
      LessonID: 'LES-201',
      Date: d1,
      StartTime: '09:00',
      EndTime: '12:00',
      InstructorID: 'INS-GLENN',
      ClientID: 'CLI-001',
      LocationID: 'LOC-PLENEY',
      Status: 'Scheduled',
      LessonType: 'Private 1-to-1',
      Notes: 'Day 2 of 3-day progression. Introduce smooth pole touch on Morzine-Les Gets link.',
      SeriesID: 'SER-BENNETT',
      UpdatedAt: yesterdayIso,
    },
    {
      LessonID: 'LES-202',
      Date: d2,
      StartTime: '09:00',
      EndTime: '12:00',
      InstructorID: 'INS-GLENN',
      ClientID: 'CLI-001',
      LocationID: 'LOC-CHAVANNES',
      Status: 'Scheduled',
      LessonType: 'Private 1-to-1',
      Notes: 'Day 3 of 3-day progression. Exploring Mont Chéry red runs with confidence.',
      SeriesID: 'SER-BENNETT',
      UpdatedAt: yesterdayIso,
    },
    {
      LessonID: 'LES-203',
      Date: d1,
      StartTime: '09:00',
      EndTime: '12:00',
      InstructorID: 'INS-OLI',
      ClientID: 'CLI-004',
      LocationID: 'LOC-PLENEY',
      Status: 'Scheduled',
      LessonType: 'Private 1-to-1',
      Notes: 'Day 2 first-timer progression — first button lift & linked turns.',
      SeriesID: 'SER-MEYER',
      UpdatedAt: yesterdayIso,
    },
    {
      LessonID: 'LES-204',
      Date: d1,
      StartTime: '13:00',
      EndTime: '16:00',
      InstructorID: 'INS-ROBERTO',
      ClientID: 'CLI-005',
      LocationID: 'LOC-ARDENT',
      Status: 'Scheduled',
      LessonType: 'Small Group Private',
      Notes: 'Day 2 teen carving progression into Avoriaz.',
      SeriesID: 'SER-PATEL',
      UpdatedAt: yesterdayIso,
    },
    {
      LessonID: 'LES-205',
      Date: d2,
      StartTime: '10:00',
      EndTime: '13:00',
      InstructorID: 'INS-SOPHIE',
      ClientID: 'CLI-006',
      LocationID: 'LOC-RHODOS',
      Status: 'Scheduled',
      LessonType: 'Private 1-to-1',
      Notes: 'Méribel day excursion — gentle valley cruise.',
      UpdatedAt: yesterdayIso,
    },

    // --- RECENT COMPLETED LESSONS (Yesterday & 2 days ago for Hours Summary & Manager Payroll) ---
    {
      LessonID: 'LES-090',
      Date: y1,
      StartTime: '09:00',
      EndTime: '12:00',
      InstructorID: 'INS-GLENN',
      ClientID: 'CLI-008',
      LocationID: 'LOC-PLENEY',
      Status: 'Completed',
      LessonType: 'Technical Clinic',
      Notes: 'Great progress on early edge engagement across Pleney reds.',
      UpdatedAt: yesterdayIso,
      PayrollApproved: true,
    },
    {
      LessonID: 'LES-091',
      Date: y1,
      StartTime: '13:30',
      EndTime: '16:00',
      InstructorID: 'INS-GLENN',
      ClientID: 'CLI-006',
      LocationID: 'LOC-CHAVANNES',
      Status: 'Completed',
      LessonType: 'Private 1-to-1',
      Notes: 'Smooth blue runs with zero knee fatigue.',
      UpdatedAt: yesterdayIso,
      PayrollApproved: false,
    },
    {
      LessonID: 'LES-092',
      Date: y1,
      StartTime: '09:00',
      EndTime: '12:30',
      InstructorID: 'INS-ROBERTO',
      ClientID: 'CLI-003',
      LocationID: 'LOC-ARDENT',
      Status: 'Completed',
      LessonType: 'Off-Piste Guiding',
      Notes: 'Fresh powder laps in Lindarets bowl.',
      UpdatedAt: yesterdayIso,
      PayrollApproved: true,
    },
    {
      LessonID: 'LES-093',
      Date: y1,
      StartTime: '09:30',
      EndTime: '12:30',
      InstructorID: 'INS-OLI',
      ClientID: 'CLI-007',
      LocationID: 'LOC-YETI',
      Status: 'Completed',
      LessonType: 'Family Private',
      Notes: 'Kids linking snowplough turns safely down blue slope.',
      UpdatedAt: yesterdayIso,
      PayrollApproved: false,
    },
    {
      LessonID: 'LES-094',
      Date: y2,
      StartTime: '09:00',
      EndTime: '13:00',
      InstructorID: 'INS-SOPHIE',
      ClientID: 'CLI-005',
      LocationID: 'LOC-PRODAINS',
      Status: 'Completed',
      LessonType: 'Small Group Private',
      Notes: 'Carving progression across Avoriaz reds.',
      UpdatedAt: yesterdayIso,
      PayrollApproved: true,
    },

    // --- UNASSIGNED DISPATCH REQUEST (Competitor feature: drag or 1-click assign to an instructor) ---
    {
      LessonID: 'LES-UNASSIGNED-1',
      Date: today,
      StartTime: '13:30',
      EndTime: '15:30',
      InstructorID: 'UNASSIGNED',
      ClientID: 'CLI-008',
      LocationID: 'LOC-PLENEY',
      Status: 'Scheduled',
      LessonType: 'Private 1-to-1',
      Notes: 'New afternoon inquiry — needs instructor assignment.',
      UpdatedAt: twoHoursAgoIso,
    },
  ];

  const notices: InstructorNotice[] = [
    {
      NoticeID: 'NTC-001',
      TargetInstructorID: 'INS-GLENN',
      SenderName: 'Lorna',
      Title: 'Bennett family chalet bus delay (+5 min)',
      Message:
        'Charlotte messaged that the shuttle from Morzine centre is running 5 minutes late. Please wait by the Pleney terrace entrance.',
      Priority: 'Urgent',
      CreatedAt: twoHoursAgoIso,
      SeenBy: {},
    },
    {
      NoticeID: 'NTC-002',
      TargetInstructorID: 'ALL',
      SenderName: 'Lorna',
      Title: 'Weekly hours sign-off by Friday 17:00',
      Message:
        'Please mark all completed lessons as Completed before Friday 17:00 so payroll & invoicing can be finalized smoothly.',
      Priority: 'Normal',
      CreatedAt: fiveHoursAgoIso,
      SeenBy: {
        'INS-ROBERTO': twoHoursAgoIso,
      },
    },
  ];

  const payrollAdjustments: PayrollAdjustment[] = [
    {
      AdjustmentID: 'ADJ-001',
      InstructorID: 'INS-SOPHIE',
      Date: y2,
      HoursDelta: 0,
      BonusEUR: 35,
      Reason: 'Off-piste safety gear & guiding supplement',
      CreatedAt: yesterdayIso,
    },
  ];

  return {
    lessons,
    instructors,
    clients,
    locations,
    availability,
    notices,
    payrollAdjustments,
  };
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  mode: 'demo',
  appsScriptUrl: '',
  weatherLiftUrl: 'https://en.portesdusoleil.com/ski-area/lifts-and-slopes-open.html',
  weatherLiftLabel: 'Portes du Soleil Lifts & Snow',
  resortName: 'Portes du Soleil · Morzine / Les Gets / Avoriaz',
  activeInstructorId: 'INS-GLENN',
  simulateOffline: false,
  lastSyncedAt: new Date().toISOString(),
};
