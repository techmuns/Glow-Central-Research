// GLOW-OWNED (founder, 9 Dec 2026): INDIA'S DEFENCE MARKET, AS PUBLISHED — the context half of the
// Components for Defence (India) report. Every figure is reproduced as its source printed it (SIPRI, the
// Ministry of Defence through PIB, Parliament's replies and Standing Committee, MP-IDSA, and Tracxn via
// PTI/IANS for venture funding), with the source's own link and date on each series. Nothing here is
// computed, converted or forecast by this dashboard: a share is the share the source printed; a revised
// year carries the revision in its note; a figure the source rounds ("₹1.78 lakh crore") is marked rounded.
// What could not be found is listed in `notFound` and shown as a gap, never filled.
// Read from the sources on 2026-12-09 and re-checked figure by figure on 2026-12-10 (28 items: no mock or
// invented figure; one exact BE figure, one source link, one derived share and two newer figures corrected). To update: replace a series' points and its source together.
export const DEFENCE_INDIA_CONTEXT = Object.freeze({
 "asOf": "2026-12-10",
 "series": {
  "sipri-milex-top5-2025": {
   "id": "sipri-milex-top5-2025",
   "title": "Top 5 military spenders, 2025 (SIPRI)",
   "unit": "USD billion",
   "points": [
    {
     "label": "United States",
     "value": 954
    },
    {
     "label": "China",
     "value": 336,
     "note": "SIPRI estimate"
    },
    {
     "label": "Russia",
     "value": 190,
     "note": "SIPRI estimate"
    },
    {
     "label": "Germany",
     "value": 114
    },
    {
     "label": "India",
     "value": 92.1,
     "note": "Rank 5; +8.9% vs 2024; 3.2% of world spending"
    }
   ],
   "source": {
    "name": "SIPRI press release 'Global military spending rise continues…' + fact sheet 'World Military Expenditure 2025' (SIPRI Milex Database, Apr 2026)",
    "url": "https://www.sipri.org/media/press-release/2026/global-military-spending-rise-continues-european-asian-expenditures-surge",
    "published": "2026-04-27"
   },
   "additionalSources": [
    {
     "name": "SIPRI fact sheet PDF (top 40 spenders, shares)",
     "url": "https://www.sipri.org/sites/default/files/Military%20Expenditure%202025.pdf",
     "published": "2026-04-27"
    }
   ]
  },
  "in-defence-production-total": {
   "id": "in-defence-production-total",
   "title": "Value of defence production in India",
   "unit": "INR crore",
   "points": [
    {
     "label": "FY2016-17",
     "value": 74054,
     "note": "Lok Sabha USQ 2548, 4 Aug 2021"
    },
    {
     "label": "FY2017-18",
     "value": 78820,
     "note": "Rajya Sabha USQ 1163, 13 Feb 2023"
    },
    {
     "label": "FY2018-19",
     "value": 81120,
     "note": "RS USQ 1163 (2023); LS USQ 2548 (2021) printed 81,121"
    },
    {
     "label": "FY2019-20",
     "value": 79071,
     "note": "PIB 5 Jul 2024 chart & RS 2023; Dec 2021 reply had 78,569.28 (revised)"
    },
    {
     "label": "FY2020-21",
     "value": 84643,
     "note": "PIB 5 Jul 2024; 2021 provisional 84,694/84,666.84"
    },
    {
     "label": "FY2021-22",
     "value": 94845,
     "note": "PIB 5 Jul 2024; RS 2023 printed 94,846"
    },
    {
     "label": "FY2022-23",
     "value": 108684,
     "note": "PIB 5 Jul 2024"
    },
    {
     "label": "FY2023-24",
     "value": 127434,
     "note": "Revised (PIB 24 Mar 2025); first announced 1,26,887 on 5 Jul 2024"
    },
    {
     "label": "FY2024-25",
     "value": 154071,
     "note": "MoD figure in Standing Committee on Defence 22nd Report (Mar 2026); PIB 20 Nov 2025 says ₹1.54 lakh crore; first announced 1,50,590 on 9 Aug 2025"
    },
    {
     "label": "FY2025-26",
     "value": 178000,
     "note": "PIB prints 'Rs 1.78 lakh crore' (rounded), +15.6%. IBEF Aug 2026 infographic (citing MoD) shows 1,77,995 — secondary"
    }
   ],
   "source": {
    "name": "PIB/MoD release 'India's annual defence production … Rs 1.78 lakh crore' (Release ID 2273824)",
    "url": "https://pib.gov.in/PressReleasePage.aspx?PRID=2273824",
    "published": "2026-06-17"
   },
   "additionalSources": [
    {
     "name": "Lok Sabha Unstarred Q 2548",
     "url": "https://sansad.in/getFile/loksabhaquestions/annex/176/AU2548.pdf?source=pqals",
     "published": "2021-08-04"
    },
    {
     "name": "Rajya Sabha Unstarred Q 1163",
     "url": "https://sansad.in/getFile/annex/259/AU1163.pdf?source=pqars",
     "published": "2023-02-13"
    },
    {
     "name": "PIB release ID 2030887 (year-wise chart FY20–FY24)",
     "url": "https://pib.gov.in/PressReleasePage.aspx?PRID=2030887",
     "published": "2024-07-05"
    },
    {
     "name": "PIB backgrounder ID 2114546",
     "url": "https://pib.gov.in/PressReleasePage.aspx?PRID=2114546",
     "published": "2025-03-24"
    },
    {
     "name": "PIB release ID 2154551",
     "url": "https://pib.gov.in/PressReleasePage.aspx?PRID=2154551",
     "published": "2025-08-09"
    },
    {
     "name": "PIB backgrounder 'Defence Atmanirbharta: Record Production and Exports'",
     "url": "https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251120699601.pdf",
     "published": "2025-11-20"
    },
    {
     "name": "Standing Committee on Defence, 22nd Report (DFG 2026-27)",
     "url": "https://sansad.in/getFile/app/lsscommittee/Defence/18_Defence_22.pdf?source=app",
     "published": "2026-03"
    }
   ]
  },
  "in-defence-production-private": {
   "id": "in-defence-production-private",
   "title": "Defence production by private companies",
   "unit": "INR crore",
   "points": [
    {
     "label": "FY2019-20",
     "value": 15894
    },
    {
     "label": "FY2020-21",
     "value": 17268
    },
    {
     "label": "FY2021-22",
     "value": 19920
    },
    {
     "label": "FY2022-23",
     "value": 21083
    },
    {
     "label": "FY2023-24",
     "value": 26506,
     "note": "Against original FY24 total of 1,26,887"
    },
    {
     "label": "FY2025-26",
     "value": 42000,
     "note": "PIB: 'around Rs 42,000 crore' (rounded)"
    }
   ],
   "source": {
    "name": "PIB release ID 2030887 (chart: DPSUs/PSUs vs private)",
    "url": "https://pib.gov.in/PressReleasePage.aspx?PRID=2030887",
    "published": "2024-07-05"
   },
   "additionalSources": [
    {
     "name": "PIB release ID 2273824 (FY26)",
     "url": "https://pib.gov.in/PressReleasePage.aspx?PRID=2273824",
     "published": "2026-06-17"
    }
   ]
  },
  "in-defence-production-dpsu-psu": {
   "id": "in-defence-production-dpsu-psu",
   "title": "Defence production by DPSUs/other PSUs",
   "unit": "INR crore",
   "points": [
    {
     "label": "FY2019-20",
     "value": 63177
    },
    {
     "label": "FY2020-21",
     "value": 67375
    },
    {
     "label": "FY2021-22",
     "value": 74925
    },
    {
     "label": "FY2022-23",
     "value": 87601
    },
    {
     "label": "FY2023-24",
     "value": 100381
    }
   ],
   "source": {
    "name": "PIB release ID 2030887 (chart)",
    "url": "https://pib.gov.in/PressReleasePage.aspx?PRID=2030887",
    "published": "2024-07-05"
   }
  },
  "in-defence-production-private-share": {
   "id": "in-defence-production-private-share",
   "title": "Private sector share of defence production (as published)",
   "unit": "%",
   "points": [
    {
     "label": "FY2023-24",
     "value": 20.8,
     "note": "PIB 5 Jul 2024; restated as 21% in PIB 9 Aug 2025"
    },
    {
     "label": "FY2024-25",
     "value": 23,
     "note": "PIB 9 Aug 2025; restated as 22% in PIB 17 Jun 2026"
    },
    {
     "label": "FY2025-26",
     "value": 24,
     "note": "Highest ever; DPSUs/PSUs ~76%"
    }
   ],
   "source": {
    "name": "PIB release ID 2273824",
    "url": "https://pib.gov.in/PressReleasePage.aspx?PRID=2273824",
    "published": "2026-06-17"
   },
   "additionalSources": [
    {
     "name": "PIB ID 2154551",
     "url": "https://pib.gov.in/PressReleasePage.aspx?PRID=2154551",
     "published": "2025-08-09"
    },
    {
     "name": "PIB ID 2030887",
     "url": "https://pib.gov.in/PressReleasePage.aspx?PRID=2030887",
     "published": "2024-07-05"
    }
   ]
  },
  "in-defence-exports-total": {
   "id": "in-defence-exports-total",
   "title": "India defence exports",
   "unit": "INR crore",
   "points": [
    {
     "label": "FY2016-17",
     "value": 1521,
     "note": "PIB Dec 2021 printed 1521.91"
    },
    {
     "label": "FY2017-18",
     "value": 4682
    },
    {
     "label": "FY2018-19",
     "value": 10745
    },
    {
     "label": "FY2019-20",
     "value": 9115
    },
    {
     "label": "FY2020-21",
     "value": 8434
    },
    {
     "label": "FY2021-22",
     "value": 12814
    },
    {
     "label": "FY2022-23",
     "value": 15920
    },
    {
     "label": "FY2023-24",
     "value": 21083,
     "note": "PIB 5 Jul 2024"
    },
    {
     "label": "FY2024-25",
     "value": 23622,
     "note": "+12.04%"
    },
    {
     "label": "FY2025-26",
     "value": 38424,
     "note": "+62.66%; to 80+ countries; 145 exporters"
    }
   ],
   "source": {
    "name": "PIB release ID 1912885 (table FY17–FY23)",
    "url": "https://pib.gov.in/PressReleasePage.aspx?PRID=1912885",
    "published": "2023-04-01"
   },
   "additionalSources": [
    {
     "name": "PIB ID 2030887",
     "url": "https://pib.gov.in/PressReleasePage.aspx?PRID=2030887",
     "published": "2024-07-05"
    },
    {
     "name": "PIB ID 2154551",
     "url": "https://pib.gov.in/PressReleasePage.aspx?PRID=2154551",
     "published": "2025-08-09"
    },
    {
     "name": "PIB ID 2248124",
     "url": "https://pib.gov.in/PressReleasePage.aspx?PRID=2248124",
     "published": "2026-04-02"
    }
   ]
  },
  "in-defence-exports-private": {
   "id": "in-defence-exports-private",
   "title": "Defence exports by private sector",
   "unit": "INR crore",
   "points": [
    {
     "label": "FY2023-24",
     "value": 15209
    },
    {
     "label": "FY2024-25",
     "value": 15233
    },
    {
     "label": "FY2025-26",
     "value": 17353,
     "note": "45.16% of total"
    }
   ],
   "source": {
    "name": "PIB release ID 2248124",
    "url": "https://pib.gov.in/PressReleasePage.aspx?PRID=2248124",
    "published": "2026-04-02"
   },
   "additionalSources": [
    {
     "name": "PIB backgrounder (FY24 split)",
     "url": "https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/apr/doc202543531401.pdf",
     "published": "2025-04"
    }
   ]
  },
  "in-defence-exports-dpsu": {
   "id": "in-defence-exports-dpsu",
   "title": "Defence exports by DPSUs",
   "unit": "INR crore",
   "points": [
    {
     "label": "FY2023-24",
     "value": 5874
    },
    {
     "label": "FY2024-25",
     "value": 8389,
     "note": "+42.85%"
    },
    {
     "label": "FY2025-26",
     "value": 21071,
     "note": "54.84% of total; +151%"
    }
   ],
   "source": {
    "name": "PIB release ID 2248124",
    "url": "https://pib.gov.in/PressReleasePage.aspx?PRID=2248124",
    "published": "2026-04-02"
   }
  },
  "sipri-india-arms-import-share": {
   "id": "sipri-india-arms-import-share",
   "title": "India's share of global arms imports (SIPRI, 5-year windows)",
   "unit": "%",
   "points": [
    {
     "label": "2015–19",
     "value": 9.1,
     "note": "As printed in Mar 2025 fact sheet"
    },
    {
     "label": "2016–20",
     "value": 9.3,
     "note": "As printed in Mar 2026 fact sheet"
    },
    {
     "label": "2020–24",
     "value": 8.3,
     "note": "Rank 2; −9.3% volume vs 2015–19; suppliers Russia 36%, France 33%, Israel 13%"
    },
    {
     "label": "2021–25",
     "value": 8.2,
     "note": "Rank 2 (after Ukraine 9.7%); −4.0% vs 2016–20; Russia 40%, France 29%, Israel 15%"
    }
   ],
   "source": {
    "name": "SIPRI Fact Sheet 'Trends in International Arms Transfers, 2025'",
    "url": "https://www.sipri.org/sites/default/files/2026-03/fs_2603_at_2025.pdf",
    "published": "2026-03",
    "note": "Fact sheet dated March 2026; press coverage 9 Mar 2026"
   },
   "additionalSources": [
    {
     "name": "SIPRI Fact Sheet 'Trends in International Arms Transfers, 2024'",
     "url": "https://www.sipri.org/sites/default/files/2025-03/fs_2503_at_2024_0.pdf",
     "published": "2025-03"
    }
   ]
  },
  "mod-domestic-earmark-cap-acq": {
   "id": "mod-domestic-earmark-cap-acq",
   "title": "Share of capital acquisition budget earmarked for domestic industry (BE)",
   "unit": "%",
   "points": [
    {
     "label": "FY2021-22",
     "value": 64
    },
    {
     "label": "FY2022-23",
     "value": 68,
     "note": "₹84,598 crore of ₹1.24 lakh crore"
    },
    {
     "label": "FY2023-24",
     "value": 75,
     "note": "approx ₹1 lakh crore"
    },
    {
     "label": "FY2024-25",
     "value": 75,
     "note": "₹1,05,518.43 crore of ₹1,40,691.24 crore — Lok Sabha reply 9 Aug 2024 as reported; primary PDF not openable from my environment"
    },
    {
     "label": "FY2025-26",
     "value": 75,
     "note": "₹1,11,544 crore"
    },
    {
     "label": "FY2026-27",
     "value": 75,
     "note": "'Around 75%', ₹1.39 lakh crore"
    }
   ],
   "source": {
    "name": "PIB release ID 1794415 (Budget 2022-23)",
    "url": "https://pib.gov.in/PressReleasePage.aspx?PRID=1794415",
    "published": "2022-02-01"
   },
   "additionalSources": [
    {
     "name": "PIB Year End Review 2023, ID 1989502",
     "url": "https://pib.gov.in/PressReleasePage.aspx?PRID=1989502",
     "published": "2023-12-22"
    },
    {
     "name": "Tribune (FY25)",
     "url": "https://www.tribuneindia.com/news/india/budget-2024-25-rs-1-05l-cr-grant-shot-in-the-arm-for-domestic-defence-industry-642666/amp",
     "published": "2024-07"
    },
    {
     "name": "PIB backgrounder Apr 2025",
     "url": "https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/apr/doc202543531401.pdf",
     "published": "2025-04"
    },
    {
     "name": "PIB backgrounder 'Defence in Union Budget 2026-27'",
     "url": "https://static.pib.gov.in/WriteReadData/specificdocs/documents/2026/feb/doc202623778301.pdf",
     "published": "2026-02-03"
    }
   ]
  },
  "mod-budget-total-be": {
   "id": "mod-budget-total-be",
   "title": "Ministry of Defence total allocation (Budget Estimates, incl. pensions)",
   "unit": "INR crore",
   "points": [
    {
     "label": "BE 2022-23",
     "value": 525166,
     "note": "PIB: 'Rs 5.25 lakh crore'; exact from PRS"
    },
    {
     "label": "BE 2023-24",
     "value": 593537.64
    },
    {
     "label": "BE 2024-25",
     "value": 621940.85,
     "note": "Full budget Jul 2024; interim (1 Feb 2024) PIB printed 6,21,540.85"
    },
    {
     "label": "BE 2025-26",
     "value": 681210.27
    },
    {
     "label": "BE 2026-27",
     "value": 784678.3,
     "note": "PIB: '₹7.85 lakh crore', +15.19%"
    }
   ],
   "source": {
    "name": "PIB release ID 1895472 (BE 2023-24)",
    "url": "https://pib.gov.in/PressReleasePage.aspx?PRID=1895472",
    "published": "2023-02-01"
   },
   "additionalSources": [
    {
     "name": "PIB ID 1794415",
     "url": "https://pib.gov.in/PressReleasePage.aspx?PRID=1794415",
     "published": "2022-02-01"
    },
    {
     "name": "PRS DFG 2022-23 Defence",
     "url": "https://prsindia.org/budgets/parliament/demand-for-grants-2022-23-analysis-defence",
     "published": "2022"
    },
    {
     "name": "PIB ID 2098431 (cites 6,21,940.85 for 2024-25)",
     "url": "https://pib.gov.in/PressReleasePage.aspx?PRID=2098431",
     "published": "2025-02-01"
    },
    {
     "name": "MP-IDSA Issue Brief 'MoD 2026–27 Budget Estimates: An Analysis' (Table 1, Union Budget docs)",
     "url": "https://idsa.in/wp-content/uploads/2026/02/Issue-Brief-Dr-SSC-Rajiv-and-Cmde-AKSingh-13-February-2026.pdf",
     "published": "2026-02-13"
    }
   ]
  },
  "mod-capital-outlay-be": {
   "id": "mod-capital-outlay-be",
   "title": "Capital Outlay on Defence Services (BE)",
   "unit": "INR crore",
   "points": [
    {
     "label": "BE 2022-23",
     "value": 152369.61,
     "note": "₹1,52,369.61 crore — Standing Committee on Defence, 21st Report (Mar 2026), table of BE by year; PIB prints it rounded as 'Rs 1.52 lakh crore'"
    },
    {
     "label": "BE 2023-24",
     "value": 162600
    },
    {
     "label": "BE 2024-25",
     "value": 172000
    },
    {
     "label": "BE 2025-26",
     "value": 180000,
     "note": "RE 2025-26 ₹1.86 lakh crore, fully utilised"
    },
    {
     "label": "BE 2026-27",
     "value": 219306.47,
     "note": "+21.84%; ₹1.85 lakh crore for capital acquisition"
    }
   ],
   "source": {
    "name": "MP-IDSA Issue Brief (Table 1, from Union Budget 2026-27 documents)",
    "url": "https://idsa.in/wp-content/uploads/2026/02/Issue-Brief-Dr-SSC-Rajiv-and-Cmde-AKSingh-13-February-2026.pdf",
    "published": "2026-02-13"
   },
   "additionalSources": [
    {
     "name": "PIB ID 1794415",
     "url": "https://pib.gov.in/PressReleasePage.aspx?PRID=1794415",
     "published": "2022-02-01"
    },
    {
     "name": "PIB ID 1895472",
     "url": "https://pib.gov.in/PressReleasePage.aspx?PRID=1895472",
     "published": "2023-02-01"
    },
    {
     "name": "PIB ID 2001375 (interim 2024-25, ₹1.72 lakh crore)",
     "url": "https://pib.gov.in/PressReleasePage.aspx?PRID=2001375",
     "published": "2024-02-01"
    },
    {
     "name": "PIB backgrounder Feb 2026",
     "url": "https://static.pib.gov.in/WriteReadData/specificdocs/documents/2026/feb/doc202623778301.pdf",
     "published": "2026-02-03"
    }
   ]
  },
  "defencetech-vc-funding-tracxn": {
   "id": "defencetech-vc-funding-tracxn",
   "title": "Indian defence-tech startup equity funding (Tracxn)",
   "unit": "USD million",
   "points": [
    {
     "label": "2016",
     "value": 5
    },
    {
     "label": "2021",
     "value": 37
    },
    {
     "label": "2022",
     "value": 75
    },
    {
     "label": "2023",
     "value": 139
    },
    {
     "label": "2024",
     "value": 125
    },
    {
     "label": "2025",
     "value": 247,
     "note": "'2025 YTD' at report time (Jan 2026); record, led by Raphe mPhibr $100M Series B. A later article (Outlook Business, 1 Nov 2026) quotes Tracxn at $282.5M for 2025 and $135.2M for 2024 without saying what it counts; this chart keeps the Jan 2026 report's own figures"
    }
   ],
   "source": {
    "name": "Free Press Journal (PTI), citing Tracxn report",
    "url": "https://www.freepressjournal.in/business/indias-defence-technology-sector-hits-record-247-million-funding-in-2025-cumulative-total-reaches-711-million",
    "published": "2026-01-29"
   },
   "additionalSources": [
    {
     "name": "Entrepreneur India, citing Tracxn",
     "url": "https://india.entrepreneur.com/finance/indian-defence-tech-records-doubling-in-invested-capital-report",
     "published": "2026-01-30"
    }
   ]
  },
  "defencetech-vc-rounds-tracxn": {
   "id": "defencetech-vc-rounds-tracxn",
   "title": "Indian defence-tech funding rounds (Tracxn)",
   "unit": "count",
   "points": [
    {
     "label": "2016",
     "value": 5
    },
    {
     "label": "2024",
     "value": 42
    },
    {
     "label": "2025",
     "value": 30,
     "note": "YTD at report time"
    }
   ],
   "source": {
    "name": "Free Press Journal (PTI), citing Tracxn",
    "url": "https://www.freepressjournal.in/business/indias-defence-technology-sector-hits-record-247-million-funding-in-2025-cumulative-total-reaches-711-million",
    "published": "2026-01-29"
   }
  },
  "spacetech-vc-funding-tracxn": {
   "id": "spacetech-vc-funding-tracxn",
   "title": "Indian spacetech startup funding (Tracxn)",
   "unit": "USD million",
   "points": [
    {
     "label": "2021",
     "value": 43,
     "note": "12 rounds"
    },
    {
     "label": "2025",
     "value": 200,
     "note": "53 rounds; record"
    },
    {
     "label": "2026 YTD (to Jul)",
     "value": 113,
     "note": "'Nearly', 24 rounds — printed by Entrepreneur India from the same Tracxn report: 'Nearly USD 113 million across 24 rounds have already come in 2026 YTD.'"
    }
   ],
   "source": {
    "name": "IANS, citing Tracxn",
    "url": "https://ianslive.in/indias-private-spacetech-sector-raises-871-million-through-july-report--20260728133235",
    "published": "2026-07-28"
   },
   "additionalSources": [
    {
     "name": "Entrepreneur India, citing Tracxn",
     "url": "https://india.entrepreneur.com/business-news/indias-spacetech-attracts-usd-871-mn-skyroot-leads-the-pack-tracxn-report",
     "published": "2026-07-29"
    }
   ]
  }
 },
 "facts": {
  "world-milex-2025": {
   "id": "world-milex-2025",
   "text": "World military expenditure reached $2887 billion in 2025, up 2.9% in real terms; the top five (US, China, Russia, Germany, India) accounted for 58%.",
   "value": "USD 2887 billion",
   "source": {
    "name": "SIPRI press release",
    "url": "https://www.sipri.org/media/press-release/2026/global-military-spending-rise-continues-european-asian-expenditures-surge",
    "published": "2026-04-27"
   }
  },
  "india-milex-share-2025": {
   "id": "india-milex-share-2025",
   "text": "India accounted for 3.2% of world military expenditure in 2025.",
   "value": "3.2%",
   "source": {
    "name": "SIPRI fact sheet 'World Military Expenditure 2025'",
    "url": "https://www.sipri.org/sites/default/files/Military%20Expenditure%202025.pdf",
    "published": "2026-04-27"
   }
  },
  "target-2029": {
   "id": "target-2029",
   "text": "The government aims for ₹3 lakh crore of defence production and ₹50,000 crore of defence exports by 2029.",
   "value": "₹3 lakh crore / ₹50,000 crore by 2029",
   "source": {
    "name": "PIB backgrounder, Release ID 2114546",
    "url": "https://pib.gov.in/PressReleasePage.aspx?PRID=2114546",
    "published": "2025-03-24"
   }
  },
  "target-fy25-missed": {
   "id": "target-fy25-missed",
   "text": "In Feb 2023 the government's stated target was ₹1,75,000 crore of defence manufacturing, including ₹35,000 crore of exports, by 2024-25. Actuals for FY25 were ₹1,54,071 crore of production and ₹23,622 crore of exports.",
   "value": "Target ₹1,75,000 cr / ₹35,000 cr by FY2024-25",
   "source": {
    "name": "Rajya Sabha Unstarred Q 1163",
    "url": "https://sansad.in/getFile/annex/259/AU1163.pdf?source=pqars",
    "published": "2023-02-13"
   }
  },
  "production-fy14": {
   "id": "production-fy14",
   "text": "PIB says indigenous defence production rose almost fourfold from ₹43,746 crore in FY2013-14. The MoD's figure in the Standing Committee report is ₹44,096 crore for the same year.",
   "value": "₹43,746 crore (FY2013-14)",
   "source": {
    "name": "PIB Release ID 2273824",
    "url": "https://pib.gov.in/PressReleasePage.aspx?PRID=2273824",
    "published": "2026-06-17"
   }
  },
  "exports-fy14": {
   "id": "exports-fy14",
   "text": "Defence exports were ₹686 crore in FY2013-14.",
   "value": "₹686 crore",
   "source": {
    "name": "PIB backgrounder",
    "url": "https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/apr/doc202543531401.pdf",
    "published": "2025-04"
   }
  },
  "exports-fy26-9m": {
   "id": "exports-fy26-9m",
   "text": "Defence exports in FY2025-26 reached ₹27,085 crore by 31 Jan 2026, per the Standing Committee on Defence ('Exports till 31.01.2026 is Rs. 27,085 Cr.').",
   "value": "₹27,085 crore (to 31 Jan 2026)",
   "source": {
    "name": "Standing Committee on Defence, 22nd Report",
    "url": "https://sansad.in/getFile/app/lsscommittee/Defence/18_Defence_22.pdf?source=app",
    "published": "2026-03"
   }
  },
  "contracts-fy25": {
   "id": "contracts-fy25",
   "text": "In 2024-25 the MoD signed 193 contracts worth ₹2,09,050 crore, of which 177 worth ₹1,68,922 crore went to domestic industry (about 81% by value — this dashboard's division of the two printed figures). In 2025-26 it signed contracts for 503 proposals worth ₹2.28 lakh crore, the highest in any year (PIB, 27 Mar 2026).",
   "value": "₹1,68,922 crore domestic of ₹2,09,050 crore",
   "source": {
    "name": "PIB backgrounder 'Defence Atmanirbharta: Record Production and Exports'",
    "url": "https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251120699601.pdf",
    "published": "2025-11-20"
   },
   "additionalSources": [
    {
     "name": "PIB release 2246125 (FY2025-26 contracts: 503 proposals, Rs 2.28 lakh crore)",
     "url": "https://pib.gov.in/PressReleasePage.aspx?PRID=2246125",
     "published": "2026-03-27"
    }
   ]
  },
  "aon-2024-indigenous": {
   "id": "aon-2024-indigenous",
   "text": "In 2024 (to November), AoNs worth ₹3,97,584.34 crore, or 94.19% of ₹4,22,129.55 crore, were accorded for procurement from indigenous sources.",
   "value": "94.19%",
   "source": {
    "name": "PIB MoD Year End Review 2024, ID 2088180",
    "url": "https://pib.gov.in/PressReleasePage.aspx?PRID=2088180",
    "published": "2024-12-26"
   }
  },
  "domestic-manufacture-65pct": {
   "id": "domestic-manufacture-65pct",
   "text": "The government states that at least 65% of defence equipment is now manufactured domestically, versus an earlier 65–70% import dependency.",
   "value": "65%",
   "source": {
    "name": "PIB backgrounder",
    "url": "https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251120699601.pdf",
    "published": "2025-11-20"
   }
  },
  "russia-share-imports": {
   "id": "russia-share-imports",
   "text": "Russia's share of India's arms imports fell from 70% (2011–15) to 51% (2016–20) and 40% (2021–25).",
   "value": "40% in 2021–25",
   "source": {
    "name": "SIPRI Fact Sheet Mar 2026",
    "url": "https://www.sipri.org/sites/default/files/2026-03/fs_2603_at_2025.pdf",
    "published": "2026-03"
   }
  },
  "defencetech-cumulative": {
   "id": "defencetech-cumulative",
   "text": "Tracxn counts $711M of all-time equity funding across 232 rounds for Indian defence-tech, with 116 VC firms participating.",
   "value": "USD 711 million / 232 rounds",
   "source": {
    "name": "Free Press Journal (PTI)",
    "url": "https://www.freepressjournal.in/business/indias-defence-technology-sector-hits-record-247-million-funding-in-2025-cumulative-total-reaches-711-million",
    "published": "2026-01-29"
   }
  },
  "spacetech-cumulative": {
   "id": "spacetech-cumulative",
   "text": "Tracxn counts $871M across 241 rounds for Indian spacetech through July 2026 (285 companies). The top-funded are Skyroot ($150M), Pixxel ($96M) and AgniKul ($76M).",
   "value": "USD 871 million / 241 rounds",
   "source": {
    "name": "IANS",
    "url": "https://ianslive.in/indias-private-spacetech-sector-raises-871-million-through-july-report--20260728133235",
    "published": "2026-07-28"
   }
  }
 },
 "notFound": [
  "Public vs private split of defence production for FY2016-17 to FY2018-19: no published year-wise split found. The PIB chart starts at FY2019-20, and a Dec 2021 reply covers only FY20 and FY21 (DPSUs, OFB, other PSUs, private).",
  "Revised DPSU/private split for FY2024-25 in crore: only percentages are published (23%, restated 22%). The Standing Committee's 'DPSUs ₹1,11,905 crore' counts the 16 DPSUs only, excluding other PSUs, so private value should not be derived from it.",
  "An exact (unrounded) FY2025-26 production figure from a primary MoD/PIB source: PIB prints only 'Rs 1.78 lakh crore' (its 17 Jun 2026 backgrounder gives FY2024-25 exactly, Rs 1,54,071 crore). IBEF's 1,77,995 is secondary.",
  "Private/DPSU percentage split of exports for FY2016-17 to FY2022-23, and a published private-share % for FY24 and FY25 (only crore values are published).",
  "Actual year-wise foreign vs domestic share of capital acquisition after FY2021-22: the Standing Committee's 21st Report (Mar 2026) now prints FY2024-25 domestic spend of ₹1,17,185.91 crore (88.22%) and FY2025-26 to Jan 2026 of ₹88,577.84 crore (69.80%), but a second table in the same report gives ₹1,28,339.05 crore for FY2024-25, so no single series is charted. There is also no MoD series for total import spend across all heads.",
  "The primary Lok Sabha reply (9 Aug 2024) for the FY2024-25 domestic earmark: it is hosted on eparlib.nic.in, which is blocked in this session's network and would need to be allowed. The figure comes from a Tribune report.",
  "Defence-tech VC for 2017–2020 and spacetech VC for 2022–2024: not given in the Tracxn coverage found. No Venture Intelligence data was accessible. Trackers disagree sharply: Inc42 reportedly puts defence-tech at about $68M in 2025 of about $78M over a decade (not verified first-hand). Treat all VC figures as tracker estimates with differing definitions.",
  "India's military spending as a share of GDP for 2025: not printed for India in the SIPRI fact sheet text I extracted."
 ]
});
