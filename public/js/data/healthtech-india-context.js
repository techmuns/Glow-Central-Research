// GLOW-OWNED (24 Dec 2026): India's health market as published — the charts under the Healthtech report. Every
// series and fact carries the page it was read from and that page's own words (`quote`); revisions and rounding
// are noted on the point. Nothing is estimated here and no currency is converted; what could not be found is in
// `notFound`. `charts` says how each is drawn (theme-report.js `sectorMarketSection`); to update a figure, edit
// its series with the new page's link and words.
export const HEALTHTECH_INDIA_CONTEXT = Object.freeze({
 "asOf": "2026-12-24",
 "series": {
  "oopeShare": {
   "id": "oopeShare",
   "title": "Out-of-pocket spending as a share of total health expenditure",
   "unit": "%",
   "points": [
    {
     "label": "FY2013-14",
     "value": 64.2
    },
    {
     "label": "FY2014-15",
     "value": 62.6
    },
    {
     "label": "FY2015-16",
     "value": 60.6
    },
    {
     "label": "FY2016-17",
     "value": 58.7
    },
    {
     "label": "FY2017-18",
     "value": 48.8,
     "note": "Survey base changes here: up to 2016-17 the household spending estimate was extrapolated from the NSS 71st round (2014); from 2017-18 it uses the NSS 75th round (2017-18). The figures either side of this year therefore rest on different surveys."
    },
    {
     "label": "FY2018-19",
     "value": 48.2
    },
    {
     "label": "FY2019-20",
     "value": 47.1
    },
    {
     "label": "FY2020-21",
     "value": 44.4
    },
    {
     "label": "FY2021-22",
     "value": 39.4
    },
    {
     "label": "FY2022-23",
     "value": 43.4
    },
    {
     "label": "FY2023-24",
     "value": 42.7,
     "note": "Newest year published."
    }
   ],
   "source": {
    "name": "National Health Accounts Estimates for India 2023-24, NHSRC / Ministry of Health and Family Welfare",
    "url": "https://nhsrcindia.org/sites/default/files/2026-11/NHA%20Report%202023-24.pdf",
    "published": "Nov 2026"
   },
   "additionalSources": [
    {
     "name": "Government Health Spending Triples, Households' Out-of-Pocket Expenditure Share Falls Sharply: National Health Accounts 2023–24, Press Information Bureau",
     "url": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2336478",
     "published": "15 Nov 2026"
    },
    {
     "name": "National Health Accounts Estimates for India 2022-23, NHSRC / Ministry of Health and Family Welfare",
     "url": "https://nhsrcindia.org/sites/default/files/2026-05/NHA%202022-23%20Report.pdf",
     "published": "May 2026"
    }
   ],
   "quote": "Out of Pocket Expenditure 64.2 62.6 60.6 58.7 48.8 48.2 47.1 44.4 39.4 43.4 42.7"
  },
  "gheShare": {
   "id": "gheShare",
   "title": "Government health expenditure as a share of total health expenditure",
   "unit": "%",
   "points": [
    {
     "label": "FY2013-14",
     "value": 28.6
    },
    {
     "label": "FY2014-15",
     "value": 29.0
    },
    {
     "label": "FY2015-16",
     "value": 30.6
    },
    {
     "label": "FY2016-17",
     "value": 32.4
    },
    {
     "label": "FY2017-18",
     "value": 40.8,
     "note": "The household survey behind the out-of-pocket part of the total changes from this year (NSS 71st round to 75th round)."
    },
    {
     "label": "FY2018-19",
     "value": 40.6
    },
    {
     "label": "FY2019-20",
     "value": 41.4
    },
    {
     "label": "FY2020-21",
     "value": 42.8
    },
    {
     "label": "FY2021-22",
     "value": 48.0
    },
    {
     "label": "FY2022-23",
     "value": 43.7
    },
    {
     "label": "FY2023-24",
     "value": 43.5,
     "note": "Same report's text prints 43.50 % of THE, Rs 4,14,196 crore, 1.43% of GDP."
    }
   ],
   "source": {
    "name": "National Health Accounts Estimates for India 2023-24, NHSRC / Ministry of Health and Family Welfare",
    "url": "https://nhsrcindia.org/sites/default/files/2026-11/NHA%20Report%202023-24.pdf",
    "published": "Nov 2026"
   },
   "additionalSources": [
    {
     "name": "Government Health Spending Triples, Households' Out-of-Pocket Expenditure Share Falls Sharply: National Health Accounts 2023–24, Press Information Bureau",
     "url": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2336478",
     "published": "15 Nov 2026"
    },
    {
     "name": "National Health Accounts Estimates for India 2022-23, NHSRC / Ministry of Health and Family Welfare",
     "url": "https://nhsrcindia.org/sites/default/files/2026-05/NHA%202022-23%20Report.pdf",
     "published": "May 2026"
    }
   ],
   "quote": "Government Health 28.6 29.0 30.6 32.4 40.8 40.6 41.4 42.8 48.0 43.7 43.5"
  },
  "healthBudget": {
   "id": "healthBudget",
   "title": "Union health budget, Department of Health and Family Welfare (Budget Estimates)",
   "unit": "INR crore",
   "points": [
    {
     "label": "FY2018-19",
     "value": 52800.0,
     "note": "Budget Estimate 2018-2019 as printed in the 2019-20 budget's Notes on Demands for Grants (Demand No. 42)."
    },
    {
     "label": "FY2019-20",
     "value": 62659.12,
     "note": "From the 2019-20 budget's Notes on Demands for Grants (Demand No. 42)."
    },
    {
     "label": "FY2020-21",
     "value": 65011.8,
     "note": "From the 2020-21 budget's Notes on Demands for Grants (Demand No. 42)."
    },
    {
     "label": "FY2021-22",
     "value": 71268.77,
     "note": "From the 2021-22 budget's Notes on Demands for Grants (Demand No. 44)."
    },
    {
     "label": "FY2022-23",
     "value": 83000.0,
     "note": "From the 2022-23 budget's Notes on Demands for Grants (Demand No. 46)."
    },
    {
     "label": "FY2023-24",
     "value": 86175.0,
     "note": "From the 2023-24 budget's Notes on Demands for Grants (Demand No. 46)."
    },
    {
     "label": "FY2024-25",
     "value": 87656.9,
     "note": "Full budget of 23 July 2024, not the February 2024 interim budget (Demand No. 46)."
    },
    {
     "label": "FY2025-26",
     "value": 95957.87,
     "note": "Printed in the 2026-27 budget document."
    },
    {
     "label": "FY2026-27",
     "value": 101709.21,
     "note": "Printed in the 2026-27 budget document."
    }
   ],
   "source": {
    "name": "Union Budget 2026-27, Notes on Demands for Grants, Demand No. 46, Department of Health and Family Welfare",
    "url": "https://www.indiabudget.gov.in/doc/eb/sbe46.pdf",
    "published": "1 Feb 2026"
   },
   "additionalSources": [
    {
     "name": "Union Budget 2019-20, Notes on Demands for Grants, Demand No. 42, Department of Health and Family Welfare",
     "url": "https://www.indiabudget.gov.in/budget2019-20/doc/eb/sbe42.pdf",
     "published": "5 Jul 2019"
    },
    {
     "name": "Union Budget 2020-21, Notes on Demands for Grants, Demand No. 42, Department of Health and Family Welfare",
     "url": "https://www.indiabudget.gov.in/budget2020-21/doc/eb/sbe42.pdf",
     "published": "1 Feb 2020"
    },
    {
     "name": "Union Budget 2021-22, Notes on Demands for Grants, Demand No. 44, Department of Health and Family Welfare",
     "url": "https://www.indiabudget.gov.in/budget2021-22/doc/eb/sbe44.pdf",
     "published": "1 Feb 2021"
    },
    {
     "name": "Union Budget 2022-23, Notes on Demands for Grants, Demand No. 46, Department of Health and Family Welfare",
     "url": "https://www.indiabudget.gov.in/budget2022-23/doc/eb/sbe46.pdf",
     "published": "1 Feb 2022"
    },
    {
     "name": "Union Budget 2023-24, Notes on Demands for Grants, Demand No. 46, Department of Health and Family Welfare",
     "url": "https://www.indiabudget.gov.in/budget2023-24/doc/eb/sbe46.pdf",
     "published": "1 Feb 2023"
    },
    {
     "name": "Union Budget 2024-25, Notes on Demands for Grants, Demand No. 46, Department of Health and Family Welfare",
     "url": "https://www.indiabudget.gov.in/budget2024-25/doc/eb/sbe46.pdf",
     "published": "23 Jul 2024"
    }
   ],
   "quote": "95957.87 90488.04 2437.82 92925.86 98780.91 2928.30 101709.21",
   "definition": "Budget Estimates, net of recoveries, Department of Health and Family Welfare only. The Department of Health Research, AYUSH and other ministries are not included."
  },
  "esanjeevani": {
   "id": "esanjeevani",
   "title": "eSanjeevani teleconsultations, cumulative",
   "unit": "crore",
   "points": [
    {
     "label": "Dec 2020",
     "value": 0.1,
     "note": "Printed as 1 million (10 lakh), reached 14 Dec 2020."
    },
    {
     "label": "Mar 2021",
     "value": 0.3,
     "note": "Printed as 3 million (30 lakh); release of 17 Mar 2021."
    },
    {
     "label": "Jun 2021",
     "value": 0.6,
     "note": "Printed as 6 million (60 lakh); release of 10 Jun 2021."
    },
    {
     "label": "Sep 2021",
     "value": 1.2,
     "note": "Printed as 1.2 crore (120 lakh); release of 21 Sep 2021."
    },
    {
     "label": "Mar 2022",
     "value": 3,
     "note": "Milestone: crossed 3 crore; release of 25 Mar 2022."
    },
    {
     "label": "Dec 2022",
     "value": 8,
     "note": "Milestone: crossed 8 crore; release of 6 Dec 2022."
    },
    {
     "label": "Jul 2023",
     "value": 13.91,
     "note": "Printed as 13,91,61,458 and 13.91 crore, as on 19 Jul 2023. Read in Indian Pharma Post's copy of the government release, not the release itself."
    },
    {
     "label": "Nov 2024",
     "value": 31.6473391,
     "note": "Printed as 31,64,73,391, as on 24 Nov 2024 (all digits kept, shown in crore)."
    },
    {
     "label": "Aug 2025",
     "value": 40,
     "note": "Printed as \"over 40 crore\", as on 10 Aug 2025."
    },
    {
     "label": "Nov 2025",
     "value": 43,
     "note": "Printed as \"over 43 crore\", as on 23 Nov 2025."
    },
    {
     "label": "Sep 2026",
     "value": 50.009273,
     "note": "Printed as 50,00,92,730, recorded on 15 Sep 2026 (all digits kept, shown in crore)."
    }
   ],
   "source": {
    "name": "E-Sanjeevani Crosses 50 Crore Teleconsultations, Press Information Bureau",
    "url": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2319427",
    "published": "6 Oct 2026"
   },
   "additionalSources": [
    {
     "name": "eSanjeevani records 1 million tele-consultations, Press Information Bureau",
     "url": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=1680535",
     "published": "14 Dec 2020"
    },
    {
     "name": "Telemedicine service completes 3 million consultations, Press Information Bureau",
     "url": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=1705358",
     "published": "17 Mar 2021"
    },
    {
     "name": "eSanjeevani completes 60 Lakh consultations, Press Information Bureau",
     "url": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=1725993",
     "published": "10 Jun 2021"
    },
    {
     "name": "eSanjeevani completes 1.2 Crore consultations, Press Information Bureau",
     "url": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=1756649",
     "published": "21 Sep 2021"
    },
    {
     "name": "eSanjeevani records 3 Crore tele-consultations, Press Information Bureau",
     "url": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=1809569",
     "published": "25 Mar 2022"
    },
    {
     "name": "eSanjeevani achieves 8 crore teleconsultations, Press Information Bureau",
     "url": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=1881185",
     "published": "6 Dec 2022"
    },
    {
     "name": "13.91 crore teleconsultations have been completed: PIB, Indian Pharma Post",
     "url": "https://www.indianpharmapost.com/policy/1391-crore-teleconsultations-have-been-completedpib-14421",
     "published": "24 Jul 2023"
    },
    {
     "name": "Lok Sabha Unstarred Question No. 850, Ministry of Health and Family Welfare",
     "url": "https://sansad.in/getFile/loksabhaquestions/annex/183/AU850_p6esyg.pdf?source=pqals",
     "published": "29 Nov 2024"
    },
    {
     "name": "Rajya Sabha Unstarred Question No. 2989, Ministry of Health and Family Welfare",
     "url": "https://sansad.in/getFile/annex/268/AU2989_jD5oJX.pdf?source=pqars",
     "published": "19 Aug 2025"
    },
    {
     "name": "Rajya Sabha Unstarred Question No. 271, Ministry of Health and Family Welfare",
     "url": "https://sansad.in/getFile/annex/269/AU271_pajxES.pdf?source=pqars",
     "published": "2 Dec 2025"
    }
   ],
   "quote": "The platform crossed the landmark on September 15, 2026 , recording a cumulative 50,00,92,730 teleconsultations across all 36 States and Union Territories",
   "definition": "Cumulative consultations at the dates shown; the dates are unevenly spaced. Milestone releases give a rounded count."
  },
  "abhaCreated": {
   "id": "abhaCreated",
   "title": "ABHA health IDs created, cumulative",
   "unit": "crore",
   "points": [
    {
     "label": "Dec 2022",
     "value": 29,
     "note": "Printed as \"more than 29 crore\"; release of 17 Dec 2022."
    },
    {
     "label": "Feb 2024",
     "value": 56.67,
     "note": "Printed as \"more than 56.67 crore\", till 29 Feb 2024."
    },
    {
     "label": "Dec 2024",
     "value": 71.16,
     "note": "Printed as 71,16,45,172 (~71.16 Cr), as on 10 Dec 2024."
    },
    {
     "label": "Feb 2025",
     "value": 73.98,
     "note": "Printed as 73,98,09,607 and \"more than 73.98 Crore\", as of 6 Feb 2025."
    },
    {
     "label": "Aug 2025",
     "value": 79.91,
     "note": "Printed as 79,91,18,072 (~79.91 Cr), as on 5 Aug 2025."
    },
    {
     "label": "Dec 2025",
     "value": 83.8,
     "note": "Printed as \"nearly 83.8 crore\", as on 10 Dec 2025."
    },
    {
     "label": "Mar 2026",
     "value": 86.6446563,
     "note": "Printed as 86,64,46,563, as on 11 Mar 2026 (all digits kept, shown in crore)."
    },
    {
     "label": "May 2026",
     "value": 90,
     "note": "Printed as \"more than 90 crore\", reached in May 2026."
    },
    {
     "label": "Jul 2026",
     "value": 93.95,
     "note": "Printed as \"over 93.95 crore\"; release of 10 Jul 2026."
    },
    {
     "label": "Aug 2026",
     "value": 96.43,
     "note": "As of 12 Aug 2026."
    }
   ],
   "source": {
    "name": "Affordable and Accessible Healthcare for All, Press Information Bureau document",
    "url": "https://static.pib.gov.in/WriteReadData/specificdocs/documents/2026/aug/doc2026812952101.pdf",
    "published": "12 Aug 2026"
   },
   "additionalSources": [
    {
     "name": "Over 4 crore health records of citizens digitized and linked with their Ayushman Bharat Health Account (ABHA) numbers, Press Information Bureau",
     "url": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=1884387",
     "published": "17 Dec 2022"
    },
    {
     "name": "Ayushman Bharat Digital Mission factsheet, Press Information Bureau",
     "url": "https://static.pib.gov.in/WriteReadData/specificdocs/documents/2024/feb/doc2024229315401.pdf",
     "published": "29 Feb 2024"
    },
    {
     "name": "Update on Ayushman Bharat Digital Mission, Press Information Bureau",
     "url": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2085201",
     "published": "17 Dec 2024"
    },
    {
     "name": "Update on the implementation of Ayushman Bharat Digital Mission (ABDM), Press Information Bureau",
     "url": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2101737",
     "published": "11 Feb 2025"
    },
    {
     "name": "Rajya Sabha Unstarred Question No. 2662, Ministry of Health and Family Welfare",
     "url": "https://sansad.in/getFile/annex/268/AU2662_bO78Ig.pdf?source=pqars",
     "published": "12 Aug 2025"
    },
    {
     "name": "Rajya Sabha Unstarred Question No. 1885, Ministry of Health and Family Welfare",
     "url": "https://sansad.in/getFile/annex/269/AU1885_I2c3GM.pdf?source=pqars",
     "published": "16 Dec 2025"
    },
    {
     "name": "Update on Progress of AB-PMJAY and ABDM, Press Information Bureau",
     "url": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2241085",
     "published": "17 Mar 2026"
    },
    {
     "name": "Ayushman Bharat Digital Mission: India's Digital Health Backbone, Press Information Bureau",
     "url": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2281466",
     "published": "6 Jul 2026"
    },
    {
     "name": "Union Health Minister Shri J P Nadda Chairs 3rd Mission Steering Group Meeting of Ayushman Bharat Digital Mission, Press Information Bureau",
     "url": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2283272",
     "published": "10 Jul 2026"
    }
   ],
   "quote": "96.43 crore ABHA health identity numbers created o Over 110 crore health records have been linked with ABHA",
   "definition": "Cumulative count at the dates shown, as the government printed it; the dates are unevenly spaced and several counts are printed as 'more than' or 'over'."
  },
  "healthRecordsLinked": {
   "id": "healthRecordsLinked",
   "title": "Health records linked to ABHA, cumulative",
   "unit": "crore",
   "points": [
    {
     "label": "Dec 2022",
     "value": 4,
     "note": "Printed as \"over 4 crore\"; release of 17 Dec 2022."
    },
    {
     "label": "Feb 2024",
     "value": 34.89,
     "note": "Printed as \"over 34.89 crore\", till 29 Feb 2024."
    },
    {
     "label": "Dec 2024",
     "value": 45.99,
     "note": "Printed as 45,99,97,067 (~45.99 Cr), as on 10 Dec 2024."
    },
    {
     "label": "Feb 2025",
     "value": 49.06,
     "note": "Printed as 49,06,02,540 (~49.06 Cr), as of 6 Feb 2025."
    },
    {
     "label": "Aug 2025",
     "value": 67.19,
     "note": "Printed as 67,19,65,690 (~67.19 Cr), as on 5 Aug 2025."
    },
    {
     "label": "Dec 2025",
     "value": 79.52,
     "note": "Printed as \"about 79.52 crore\", as on 10 Dec 2025."
    },
    {
     "label": "Mar 2026",
     "value": 90.7014529,
     "note": "Printed as 90,70,14,529, as on 11 Mar 2026 (all digits kept, shown in crore)."
    },
    {
     "label": "May 2026",
     "value": 100,
     "note": "Printed as \"over 100 crore\", reached in May 2026."
    },
    {
     "label": "Jul 2026",
     "value": 105,
     "note": "Printed as 105 crore; release of 10 Jul 2026."
    },
    {
     "label": "Aug 2026",
     "value": 110,
     "note": "Printed as \"Over 110 crore\", as of 12 Aug 2026."
    }
   ],
   "source": {
    "name": "Affordable and Accessible Healthcare for All, Press Information Bureau document",
    "url": "https://static.pib.gov.in/WriteReadData/specificdocs/documents/2026/aug/doc2026812952101.pdf",
    "published": "12 Aug 2026"
   },
   "additionalSources": [
    {
     "name": "Over 4 crore health records of citizens digitized and linked with their Ayushman Bharat Health Account (ABHA) numbers, Press Information Bureau",
     "url": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=1884387",
     "published": "17 Dec 2022"
    },
    {
     "name": "Ayushman Bharat Digital Mission factsheet, Press Information Bureau",
     "url": "https://static.pib.gov.in/WriteReadData/specificdocs/documents/2024/feb/doc2024229315401.pdf",
     "published": "29 Feb 2024"
    },
    {
     "name": "Update on Ayushman Bharat Digital Mission, Press Information Bureau",
     "url": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2085201",
     "published": "17 Dec 2024"
    },
    {
     "name": "Update on the implementation of Ayushman Bharat Digital Mission (ABDM), Press Information Bureau",
     "url": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2101737",
     "published": "11 Feb 2025"
    },
    {
     "name": "Rajya Sabha Unstarred Question No. 2662, Ministry of Health and Family Welfare",
     "url": "https://sansad.in/getFile/annex/268/AU2662_bO78Ig.pdf?source=pqars",
     "published": "12 Aug 2025"
    },
    {
     "name": "Rajya Sabha Unstarred Question No. 1885, Ministry of Health and Family Welfare",
     "url": "https://sansad.in/getFile/annex/269/AU1885_I2c3GM.pdf?source=pqars",
     "published": "16 Dec 2025"
    },
    {
     "name": "Update on Progress of AB-PMJAY and ABDM, Press Information Bureau",
     "url": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2241085",
     "published": "17 Mar 2026"
    },
    {
     "name": "Ayushman Bharat Digital Mission: India's Digital Health Backbone, Press Information Bureau",
     "url": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2281466",
     "published": "6 Jul 2026"
    },
    {
     "name": "Union Health Minister Shri J P Nadda Chairs 3rd Mission Steering Group Meeting of Ayushman Bharat Digital Mission, Press Information Bureau",
     "url": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2283272",
     "published": "10 Jul 2026"
    }
   ],
   "quote": "96.43 crore ABHA health identity numbers created o Over 110 crore health records have been linked with ABHA",
   "definition": "Cumulative count at the dates shown, as the government printed it; the dates are unevenly spaced and several counts are printed as 'more than' or 'over'."
  },
  "deviceExports": {
   "id": "deviceExports",
   "title": "Medical device exports",
   "unit": "USD million",
   "points": [
    {
     "label": "FY2019-20",
     "value": 2293,
     "note": "From the Rajya Sabha reply of 4 Feb 2025; its later years match this series exactly."
    },
    {
     "label": "FY2020-21",
     "value": 2532
    },
    {
     "label": "FY2021-22",
     "value": 2923
    },
    {
     "label": "FY2022-23",
     "value": 3391
    },
    {
     "label": "FY2023-24",
     "value": 3785
    },
    {
     "label": "FY2024-25",
     "value": 4014,
     "note": "The Economic Survey 2025-26 release gives a rounded USD 4.1 billion for FY25; the trade table's own total is kept here."
    }
   ],
   "source": {
    "name": "Department of Pharmaceuticals: Medical Devices Manufacturers, Press Information Bureau",
    "url": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2239576",
    "published": "13 Mar 2026"
   },
   "additionalSources": [
    {
     "name": "Rajya Sabha Unstarred Question No. 181, Department of Pharmaceuticals",
     "url": "https://sansad.in/getFile/annex/267/AU181_HboFyN.pdf?source=pqars",
     "published": "4 Feb 2025"
    },
    {
     "name": "Economic Survey 2025-26 Highlights India’s Shift Toward High-Value Pharma and Innovation, Press Information Bureau",
     "url": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2221080",
     "published": "30 Jan 2026"
    }
   ],
   "quote": "Total 2,532 2,923 3,391 3,785 4,014"
  },
  "deviceImports": {
   "id": "deviceImports",
   "title": "Medical device imports",
   "unit": "USD million",
   "points": [
    {
     "label": "FY2019-20",
     "value": 5845,
     "note": "From the Rajya Sabha reply of 4 Feb 2025; its later years match this series exactly."
    },
    {
     "label": "FY2020-21",
     "value": 6242
    },
    {
     "label": "FY2021-22",
     "value": 8540
    },
    {
     "label": "FY2022-23",
     "value": 7492
    },
    {
     "label": "FY2023-24",
     "value": 8188
    },
    {
     "label": "FY2024-25",
     "value": 8822
    }
   ],
   "source": {
    "name": "Rajya Sabha Unstarred Question No. 2735, Department of Pharmaceuticals (source: DGCIS)",
    "url": "https://sansad.in/getFile/annex/270/AU2735_IFwXs4.pdf?source=pqars",
    "published": "17 Mar 2026"
   },
   "additionalSources": [
    {
     "name": "Rajya Sabha Unstarred Question No. 181, Department of Pharmaceuticals",
     "url": "https://sansad.in/getFile/annex/267/AU181_HboFyN.pdf?source=pqars",
     "published": "4 Feb 2025"
    }
   ],
   "quote": "TOTAL 6242 8540 7492 8188 8822"
  },
  "deviceFdi": {
   "id": "deviceFdi",
   "title": "Foreign direct investment into medical devices",
   "unit": "INR crore",
   "points": [
    {
     "label": "FY2018-19",
     "value": 1108
    },
    {
     "label": "FY2019-20",
     "value": 2196
    },
    {
     "label": "FY2020-21",
     "value": 511
    },
    {
     "label": "FY2021-22",
     "value": 1545
    },
    {
     "label": "FY2022-23",
     "value": 3123
    },
    {
     "label": "FY2023-24",
     "value": 3978
    },
    {
     "label": "FY2024-25",
     "value": 5253
    },
    {
     "label": "FY2025-26",
     "value": 3302,
     "note": "Full year, from the Department of Pharmaceuticals' year-end review of 16 Dec 2026; the March 2026 release had ₹2,944 crore up to December 2025."
    }
   ],
   "source": {
    "name": "Department of Pharmaceuticals: Medical Devices Manufacturers, Press Information Bureau",
    "url": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2239576",
    "published": "13 Mar 2026"
   },
   "additionalSources": [
    {
     "name": "Year End review of Department of Pharmaceuticals for the year 2026 (carries the FY2025-26 figure quoted), Press Information Bureau",
     "url": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2350380",
     "published": "16 Dec 2026"
    }
   ],
   "quote": "Medical Devices : Attracted ₹3,302 crore"
  },
  "healthPremium": {
   "id": "healthPremium",
   "title": "Health insurance premium (general and health insurers)",
   "unit": "INR crore",
   "points": [
    {
     "label": "FY2017-18",
     "value": 37029,
     "note": "From the IRDAI Annual Report 2018-19."
    },
    {
     "label": "FY2018-19",
     "value": 44873,
     "note": "From the IRDAI Annual Report 2018-19."
    },
    {
     "label": "FY2019-20",
     "value": 50758.07,
     "note": "From the IRDAI Annual Report 2020-21."
    },
    {
     "label": "FY2020-21",
     "value": 58237.86,
     "note": "From the IRDAI Annual Report 2021-22."
    },
    {
     "label": "FY2021-22",
     "value": 73051.52,
     "note": "From the IRDAI Annual Report 2021-22."
    },
    {
     "label": "FY2022-23",
     "value": 89491.76,
     "note": "From the IRDAI Annual Report 2022-23."
    },
    {
     "label": "FY2023-24",
     "value": 107680.74
    },
    {
     "label": "FY2024-25",
     "value": 117504.82
    }
   ],
   "source": {
    "name": "IRDAI Annual Report 2024-25",
    "url": "https://irdai.gov.in/documents/37343/366637/%E0%A4%86%E0%A4%88%E0%A4%86%E0%A4%B0%E0%A4%A1%E0%A5%80%E0%A4%8F%E0%A4%86%E0%A4%88+%E0%A4%B5%E0%A4%BE%E0%A4%B0%E0%A5%8D%E0%A4%B7%E0%A4%BF%E0%A4%95+%E0%A4%B0%E0%A4%BF%E0%A4%AA%E0%A5%8B%E0%A4%B0%E0%A5%8D%E0%A4%9F+_+IRDAI+Annual+Report+2024-25.pdf/06f02832-66a3-6308-a16f-f46a6640fc93?version=2.0&t=1767598639163&download=true",
    "published": "5 Jan 2026"
   },
   "additionalSources": [
    {
     "name": "IRDAI Annual Report 2018-19",
     "url": "https://irdai.gov.in/documents/37343/366637/Annual+Report+2018-19.pdf/6f3fc172-6c61-dd65-9c11-dc5865511a04?version=3.4&t=1657387042859&download=true",
     "published": "9 Jul 2022"
    },
    {
     "name": "IRDAI Annual Report 2020-21",
     "url": "https://irdai.gov.in/documents/37343/366637/Annual+Report+2020-21.pdf/e187558c-00dd-078c-b679-90c6488f4dd0?version=1.1&t=1640254592193&download=true",
     "published": "23 Dec 2021"
    },
    {
     "name": "IRDAI Annual Report 2021-22",
     "url": "https://irdai.gov.in/documents/37343/366637/Annual+Report+2021-22.pdf/5ac27b18-2520-1186-8807-00e0342d9f2d?version=1.0&t=1671780581841&download=true",
     "published": "23 Dec 2022"
    },
    {
     "name": "IRDAI Annual Report 2022-23",
     "url": "https://irdai.gov.in/documents/37343/366637/%E0%A4%B5%E0%A4%BE%E0%A4%B0%E0%A5%8D%E0%A4%B7%E0%A4%BF%E0%A4%95+%E0%A4%B0%E0%A4%BF%E0%A4%AA%E0%A5%8B%E0%A4%B0%E0%A5%8D%E0%A4%9F+_+Annual+Report+2022-23.pdf/c3ecf83d-ddc1-3d13-da8c-c64364baf20f?version=1.0&t=1703656400415&download=true",
     "published": "27 Dec 2023"
    }
   ],
   "quote": "Total 1,07,680.74 1,17,504.82",
   "definition": "General and stand-alone health insurers; excludes personal accident and travel insurance and business carried out in foreign countries."
  },
  "livesCovered": {
   "id": "livesCovered",
   "title": "People covered by health insurance (general and health insurers)",
   "unit": "crore",
   "points": [
    {
     "label": "FY2017-18",
     "value": 48.2,
     "note": "From the IRDAI Annual Report 2018-19."
    },
    {
     "label": "FY2018-19",
     "value": 47.2,
     "note": "From the IRDAI Annual Report 2018-19."
    },
    {
     "label": "FY2019-20",
     "value": 49.8713,
     "note": "From the IRDAI Annual Report 2020-21."
    },
    {
     "label": "FY2020-21",
     "value": 51.4747,
     "note": "From the IRDAI Annual Report 2021-22."
    },
    {
     "label": "FY2021-22",
     "value": 52.0419,
     "note": "From the IRDAI Annual Report 2021-22."
    },
    {
     "label": "FY2022-23",
     "value": 55.0036,
     "note": "From the IRDAI Annual Report 2022-23."
    },
    {
     "label": "FY2023-24",
     "value": 57.2871
    },
    {
     "label": "FY2024-25",
     "value": 58.0647
    }
   ],
   "source": {
    "name": "IRDAI Annual Report 2024-25",
    "url": "https://irdai.gov.in/documents/37343/366637/%E0%A4%86%E0%A4%88%E0%A4%86%E0%A4%B0%E0%A4%A1%E0%A5%80%E0%A4%8F%E0%A4%86%E0%A4%88+%E0%A4%B5%E0%A4%BE%E0%A4%B0%E0%A5%8D%E0%A4%B7%E0%A4%BF%E0%A4%95+%E0%A4%B0%E0%A4%BF%E0%A4%AA%E0%A5%8B%E0%A4%B0%E0%A5%8D%E0%A4%9F+_+IRDAI+Annual+Report+2024-25.pdf/06f02832-66a3-6308-a16f-f46a6640fc93?version=2.0&t=1767598639163&download=true",
    "published": "5 Jan 2026"
   },
   "additionalSources": [
    {
     "name": "IRDAI Annual Report 2018-19",
     "url": "https://irdai.gov.in/documents/37343/366637/Annual+Report+2018-19.pdf/6f3fc172-6c61-dd65-9c11-dc5865511a04?version=3.4&t=1657387042859&download=true",
     "published": "9 Jul 2022"
    },
    {
     "name": "IRDAI Annual Report 2020-21",
     "url": "https://irdai.gov.in/documents/37343/366637/Annual+Report+2020-21.pdf/e187558c-00dd-078c-b679-90c6488f4dd0?version=1.1&t=1640254592193&download=true",
     "published": "23 Dec 2021"
    },
    {
     "name": "IRDAI Annual Report 2021-22",
     "url": "https://irdai.gov.in/documents/37343/366637/Annual+Report+2021-22.pdf/5ac27b18-2520-1186-8807-00e0342d9f2d?version=1.0&t=1671780581841&download=true",
     "published": "23 Dec 2022"
    },
    {
     "name": "IRDAI Annual Report 2022-23",
     "url": "https://irdai.gov.in/documents/37343/366637/%E0%A4%B5%E0%A4%BE%E0%A4%B0%E0%A5%8D%E0%A4%B7%E0%A4%BF%E0%A4%95+%E0%A4%B0%E0%A4%BF%E0%A4%AA%E0%A5%8B%E0%A4%B0%E0%A5%8D%E0%A4%9F+_+Annual+Report+2022-23.pdf/c3ecf83d-ddc1-3d13-da8c-c64364baf20f?version=1.0&t=1703656400415&download=true",
     "published": "27 Dec 2023"
    }
   ],
   "quote": "Total 268.29 264.90 5,728.71 5,806.47 1,07,680.74 1,17,504.82",
   "definition": "General and stand-alone health insurers; excludes personal accident and travel insurance and business carried out in foreign countries. The 2024-25 total is 2,454.00 lakh under government-sponsored business, 2,751.01 lakh under group and 601.46 lakh under individual policies. The report prints lakh; shown here in crore (100 lakh = 1 crore)."
  },
  "healthtechFunding": {
   "id": "healthtechFunding",
   "title": "Venture funding into Indian healthtech (Tracxn)",
   "unit": "USD million",
   "points": [
    {
     "label": "2017",
     "value": 274
    },
    {
     "label": "2018",
     "value": 628
    },
    {
     "label": "2019",
     "value": 739
    },
    {
     "label": "2020",
     "value": 870
    },
    {
     "label": "2021",
     "value": 3000,
     "note": "Rounded on the page: printed as $3B in the table and \"more than $3B\" in the text."
    },
    {
     "label": "2022",
     "value": 1390,
     "note": "Printed as $1.39B."
    },
    {
     "label": "2023",
     "value": 500
    },
    {
     "label": "2024",
     "value": 1250,
     "note": "Printed as $1.25B."
    },
    {
     "label": "2025",
     "value": 853
    },
    {
     "label": "2026",
     "value": 802,
     "note": "Part-year: page last updated 30 November 2026, printed as \"till date\"."
    }
   ],
   "source": {
    "name": "HealthTech startups in India, Tracxn",
    "url": "https://tracxn.com/d/explore/healthtech-startups-in-india/__MutePgNynK-p_w7M5fCLi6PdHq4hFSDFEA0QmrNLscA",
    "published": "30 Nov 2026 (last updated)"
   },
   "additionalSources": [],
   "quote": "There has been a total funding of $802M in 2026 till date.",
   "definition": "Calendar years, Tracxn's own definition of HealthTech. One tracker throughout; other trackers count different deals and are not mixed in."
  },
  "oopeInternational": {
   "id": "oopeInternational",
   "title": "Out-of-pocket share of health spending, 2023: India and peers",
   "unit": "%",
   "points": [
    {
     "label": "India",
     "value": 43.89,
     "note": "India. Measured on current health expenditure, so it is not the same figure as the National Health Accounts share of total health expenditure (42.7 for FY2023-24)."
    },
    {
     "label": "China",
     "value": 32.17
    },
    {
     "label": "Indonesia",
     "value": 31.08
    },
    {
     "label": "Brazil",
     "value": 26.23
    },
    {
     "label": "United Kingdom",
     "value": 14.63
    },
    {
     "label": "United States",
     "value": 10.93
    },
    {
     "label": "Thailand",
     "value": 9.93
    },
    {
     "label": "South Africa",
     "value": 6.69
    }
   ],
   "source": {
    "name": "World Bank, World Development Indicators (WHO Global Health Expenditure Database)",
    "url": "https://data.worldbank.org/indicator/SH.XPD.OOPC.CH.ZS",
    "published": "16 Dec 2026"
   },
   "additionalSources": [
    {
     "name": "The same indicator from the World Bank data service, which the figures were read from",
     "url": "https://api.worldbank.org/v2/country/IN;CN;US;BR;ID;TH;GB;ZA/indicator/SH.XPD.OOPC.CH.ZS?format=json&date=2015:2025&per_page=200",
     "published": "16 Dec 2026"
    }
   ],
   "quote": "\"country\":{\"id\":\"IN\",\"value\":\"India\"} \"date\":\"2023\",\"value\":43.88510513",
   "highlight": "India",
   "definition": "All countries for calendar 2023, one source. Values are the World Bank's own, unrounded."
  },
  "healthSpendInternational": {
   "id": "healthSpendInternational",
   "title": "Health spending as a share of GDP, 2023: India and peers",
   "unit": "%",
   "points": [
    {
     "label": "United States",
     "value": 16.69
    },
    {
     "label": "United Kingdom",
     "value": 10.99
    },
    {
     "label": "Brazil",
     "value": 9.73
    },
    {
     "label": "South Africa",
     "value": 8.91
    },
    {
     "label": "China",
     "value": 5.94
    },
    {
     "label": "Thailand",
     "value": 4.54
    },
    {
     "label": "India",
     "value": 3.34,
     "note": "India."
    },
    {
     "label": "Indonesia",
     "value": 2.7
    }
   ],
   "source": {
    "name": "World Bank, World Development Indicators (WHO Global Health Expenditure Database)",
    "url": "https://data.worldbank.org/indicator/SH.XPD.CHEX.GD.ZS",
    "published": "16 Dec 2026"
   },
   "additionalSources": [
    {
     "name": "The same indicator from the World Bank data service, which the figures were read from",
     "url": "https://api.worldbank.org/v2/country/IN;CN;US;BR;ID;TH;GB;ZA/indicator/SH.XPD.CHEX.GD.ZS?format=json&date=2015:2025&per_page=200",
     "published": "16 Dec 2026"
    }
   ],
   "quote": "\"country\":{\"id\":\"IN\",\"value\":\"India\"} \"date\":\"2023\",\"value\":3.33944035",
   "highlight": "India",
   "definition": "All countries for calendar 2023, one source. Values are the World Bank's own, unrounded."
  }
 },
 "facts": {
  "pmjayCards": {
   "text": "Ayushman Bharat PM-JAY crossed 50 crore Ayushman Cards on 6 December 2026.",
   "source": {
    "name": "AB PM-JAY crosses 50 crore Ayushman Cards, ANI via Asianet Newsable",
    "url": "https://newsable.asianetnews.com/india/ab-pm-jay-health-scheme-crosses-milestone-of-50-crore-ayushman-cards-articleshow-at8rqs5",
    "published": "6 Dec 2026"
   },
   "quote": "has crossed the milestone of 50 crore Ayushman Cards"
  },
  "pmjayAdmissions": {
   "text": "Over 14 crore hospital admissions worth more than ₹2.18 lakh crore had been authorised under PM-JAY by 6 December 2026.",
   "source": {
    "name": "AB PM-JAY crosses 50 crore Ayushman Cards, ANI via Asianet Newsable",
    "url": "https://newsable.asianetnews.com/india/ab-pm-jay-health-scheme-crosses-milestone-of-50-crore-ayushman-cards-articleshow-at8rqs5",
    "published": "6 Dec 2026"
   },
   "quote": "over 14 crore hospital admissions worth more than ₹2.18 lakh crore have been authorised under the scheme"
  },
  "pmjayYear": {
   "text": "In 2025-26 alone, 2.74 crore hospital admissions worth ₹48,828.95 crore were authorised under PM-JAY.",
   "source": {
    "name": "Rajya Sabha Unstarred Question No. 2680, Ministry of Health and Family Welfare",
    "url": "https://sansad.in/getFile/annex/271/AU2680_AJfUrQ.pdf?source=pqars",
    "published": "11 Aug 2026"
   },
   "quote": "During 2025-26, a total of 2.74 crore hospital admissions amounting to Rs. 48,828.95 crore have been authorized under the scheme"
  },
  "pmjayHospitals": {
   "text": "39,733 hospitals were empanelled under PM-JAY on 30 November 2026: 18,887 private and 20,846 public.",
   "source": {
    "name": "Rajya Sabha Unstarred Question No. 247, Ministry of Health and Family Welfare",
    "url": "https://sansad.in/getFile/annex/272/AU247_FSoaBK.pdf?source=pqars",
    "published": "22 Dec 2026"
   },
   "quote": "As on 30.11.2026, a total of 39,733 hospitals are empanelled under the scheme, comprising 18,887 private hospitals and 20,846 public hospitals"
  },
  "publicBeds": {
   "text": "Government health centres, hospitals and medical colleges had 8,18,661 beds on 31 March 2023. Private hospitals are not in this count.",
   "source": {
    "name": "Lok Sabha Unstarred Question No. 2228, Ministry of Health and Family Welfare (Health Dynamics of India 2022-23)",
    "url": "https://sansad.in/getFile/loksabhaquestions/annex/185/AU2228_7dCmbt.pdf?source=pqals",
    "published": "1 Aug 2025"
   },
   "quote": "there were 8,18,661 beds at PHC, CHC, Sub District Hospital, District Hospital and Medical Colleges in India as on 31.03.2023"
  },
  "deviceMarket": {
   "text": "The Minister of State put India's medical devices sector at around $14 billion, expected to grow to $30 billion by 2030 (December 2024).",
   "source": {
    "name": "Indian medical devices sector size expected to grow to USD 30 Billion by 2030: Anupriya Patel, Medical Dialogues",
    "url": "https://medicaldialogues.in/amp/news/industry/pharma/indian-medical-devices-sector-size-expected-to-grow-to-usd-30-billion-by-2030-anupriya-patel-140245",
    "published": "22 Dec 2024"
   },
   "quote": "the size of the Indian medical devices sector is estimated to be around $14 billion and it is expected to grow to $30 Billion by 2030"
  },
  "deviceMarketStudy": {
   "text": "A study cited in Parliament put the device market at US$ 11 billion in 2020 and expected US$ 50 billion by 2030, which differs from the $30 billion the minister gave in December 2024.",
   "source": {
    "name": "Rajya Sabha Unstarred Question No. 2739, Department of Pharmaceuticals (citing the Foundation for MSME Clusters)",
    "url": "https://sansad.in/getFile/annex/267/AU2739_kdt85r.pdf?source=pqars",
    "published": "25 Mar 2025"
   },
   "quote": "medical devices market is estimated at US$ 11 billion in 2020 and expected to grow to US$ 50 billion by 2030"
  },
  "deviceImportDependence": {
   "text": "Imports meet around 60% of India's medical device use, the government said in March 2026.",
   "source": {
    "name": "Rajya Sabha Unstarred Question No. 2735, Department of Pharmaceuticals (source: DGCIS)",
    "url": "https://sansad.in/getFile/annex/270/AU2735_IFwXs4.pdf?source=pqars",
    "published": "17 Mar 2026"
   },
   "quote": "Imports constitute around 60% of the domestic consumption of medical devices"
  },
  "deviceImportDependence2020": {
   "text": "In 2020 the government assessed that imports made up more than 85% of the medical device market.",
   "source": {
    "name": "Rajya Sabha Unstarred Question No. 989, Department of Pharmaceuticals",
    "url": "https://sansad.in/getFile/annex/268/AU989_amlCIO.pdf?source=pqars",
    "published": "29 Jul 2025"
   },
   "quote": "which contributed to more than 85% of the market"
  },
  "deviceMakers": {
   "text": "4,108 medical device manufacturers were licensed in India in March 2026.",
   "source": {
    "name": "Department of Pharmaceuticals: Medical Devices Manufacturers, Press Information Bureau",
    "url": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2239576",
    "published": "13 Mar 2026"
   },
   "quote": "currently 4108 medical device manufacturers are licensed in the country"
  },
  "devicePli": {
   "text": "The production incentive for medical devices now runs to FY2035-36, with approximately ₹2,700 crore left to use from a ₹3,420 crore outlay.",
   "source": {
    "name": "Rajya Sabha Unstarred Question No. 192, Department of Pharmaceuticals",
    "url": "https://sansad.in/getFile/annex/272/AU192_56IegY.pdf?source=pqars",
    "published": "22 Dec 2026"
   },
   "quote": "scheme proposes to utilize remaining outlay from ₹3,420 crore which will be approximately ₹2,700 crore"
  },
  "deviceFdiRule": {
   "text": "Up to 100% foreign investment is allowed under the automatic route for making medical devices, new plants or existing ones.",
   "source": {
    "name": "FDI for Make in India, Press Information Bureau",
    "url": "https://www.pib.gov.in/newsite/PrintRelease.aspx?relid=200378",
    "published": "18 Mar 2020"
   },
   "quote": "permitted FDI up to 100% under the automatic route for manufacturing of medical devices, without any distinction of greenfield or brownfield"
  },
  "deviceRegulation": {
   "text": "All medical devices have been regulated as drugs since 1 April 2020.",
   "source": {
    "name": "Rajya Sabha Unstarred Question No. 342, Department of Pharmaceuticals",
    "url": "https://sansad.in/getFile/annex/270/AU342_hCQNus.pdf?source=pqars",
    "published": "3 Feb 2026"
   },
   "quote": "notified all the medical devices intended for use in human beings or animals as ‘Drugs’ under the Drugs and Cosmetics Act 1940 w.e.f. 01.04.2020"
  },
  "deviceLicensing": {
   "text": "Since 1 October 2023 no medical device may be made, imported or sold in India without a registration or licence (a law firm's reading of the Medical Devices Rules, 2017).",
   "source": {
    "name": "CDSCO registration for medical devices in India, Khurana & Khurana",
    "url": "https://www.khuranaandkhurana.com/cdsco-registration-for-medical-devices-in-india",
    "published": "4 Dec 2026"
   },
   "quote": "With effect from 1 October 2023, no medical device may be manufactured, imported, sold or distributed in India without a registration or licence under the Medical Devices Rules, 2017"
  },
  "abdmBudget": {
   "text": "The 2026-27 budget gives the National Digital Health Mission ₹350.00 crore, against ₹340.11 crore budgeted for 2025-26.",
   "source": {
    "name": "Union Budget 2026-27, Notes on Demands for Grants, Demand No. 46, Department of Health and Family Welfare",
    "url": "https://www.indiabudget.gov.in/doc/eb/sbe46.pdf",
    "published": "1 Feb 2026"
   },
   "quote": "National Digital Health Mission - NHM 212.58 ... 212.58 340.11 ... 340.11 324.26 ... 324.26 350.00 ... 350.00"
  },
  "pmjayBudget": {
   "text": "The 2026-27 budget gives PM-JAY ₹9,500.00 crore; the revised estimate for 2025-26 was ₹8,995.00 crore.",
   "source": {
    "name": "Union Budget 2026-27, Notes on Demands for Grants, Demand No. 46, Department of Health and Family Welfare",
    "url": "https://www.indiabudget.gov.in/doc/eb/sbe46.pdf",
    "published": "1 Feb 2026"
   },
   "quote": "6982.80 ... 6982.80 9400.00 1.00 9401.00 8995.00 ... 8995.00 9499.00 1.00 9500.00"
  },
  "abdmFacilities": {
   "text": "Over 5.47 lakh health facilities and more than 10.50 lakh healthcare professionals were registered on the digital health mission on 12 August 2026.",
   "source": {
    "name": "Affordable and Accessible Healthcare for All, Press Information Bureau document",
    "url": "https://static.pib.gov.in/WriteReadData/specificdocs/documents/2026/aug/doc2026812952101.pdf",
    "published": "12 Aug 2026"
   },
   "quote": "Over 5.47 lakh health facilities have been registered on the platform o More than 10.50 lakh healthcare professionals have been registered on the platform"
  },
  "dpdp": {
   "text": "The Digital Personal Data Protection Rules were notified on 14 November 2025, with an eighteen-month period for phased compliance.",
   "source": {
    "name": "DPDP Rules, 2025 Notified, Press Information Bureau",
    "url": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2190655",
    "published": "17 Nov 2025"
   },
   "quote": "The Rules introduce an eighteen-month period for phased compliance."
  },
  "healthtechMarket": {
   "text": "Inc42 projects India's healthtech market will pass $37 Bn by 2030, growing at 39% CAGR from 2025. This is a media company's forecast, not a government figure.",
   "source": {
    "name": "Are VCs Rethinking Their Healthtech Bets?, Inc42",
    "url": "https://inc42.com/buzz/why-vcs-are-rethinking-their-healthtech-bets/",
    "published": "21 Jan 2026"
   },
   "quote": "the market for healthtech is projected to grow at 39% CAGR from 2025 to breach the $37 Bn+ mark by 2030"
  },
  "healthtechCompanies": {
   "text": "Tracxn lists about 17,100 healthtech companies in India; about 1,870 of them are funded and 6 are unicorns.",
   "source": {
    "name": "HealthTech startups in India, Tracxn",
    "url": "https://tracxn.com/d/explore/healthtech-startups-in-india/__MutePgNynK-p_w7M5fCLi6PdHq4hFSDFEA0QmrNLscA",
    "published": "30 Nov 2026 (last updated)"
   },
   "quote": "The HealthTech sector in India comprises 17.1K companies , including 1.87K funded companies having collectively raised $11.2B in venture capital money and private equity."
  }
 },
 "notFound": [
  "National Health Accounts for 2024-25: not published; 2023-24 is the newest year.",
  "IRDAI health insurance figures for FY2025-26: no annual report found yet.",
  "Medical device exports and imports for FY2018-19: not found in a government table on the same basis; the series start at FY2019-20.",
  "Medical device exports and imports for full-year FY2025-26 from a government source: not found.",
  "ABHA IDs created and records linked before December 2022: no dated government release opened, so the 2021 and early 2022 points are missing.",
  "ABHA figures after 12 August 2026 from a government source: not found.",
  "eSanjeevani dated count after 15 September 2026: not found.",
  "A current all-India hospital bed count covering public and private hospitals from the government: not found. Only the government-facility count at 31 March 2023 was read.",
  "A government figure for the size of India's digital health or healthtech market: not found.",
  "BCG and B Capital's digital health market estimate: the page refused access, so it is not used.",
  "CDSCO's own page for the October 2022 and October 2023 device licensing dates: could not be opened; a law firm's page is used for October 2023 and says so.",
  "Department of Pharmaceuticals Annual Report 2025-26: the site refused the connection."
 ],
 "charts": [
  {
   "id": "venture",
   "title": "Venture money into Indian healthtech (2026 to November)",
   "series": [
    "healthtechFunding"
   ],
   "facts": [
    "healthtechCompanies"
   ],
   "method": "Tracxn’s own count of all healthtech deals. It is wider than the funding rounds above, which are only the ones our records hold, so the two totals differ.",
   "wide": true
  },
  {
   "id": "who-pays",
   "title": "Who pays for healthcare: families or government",
   "series": [
    "oopeShare",
    "gheShare"
   ],
   "labels": [
    "Families, out of pocket",
    "Government"
   ],
   "method": "Share of all health spending in India, National Health Accounts. The rest is insurance, companies and donors. The household survey behind the family share changed in 2017-18, so part of that year’s fall is the survey, not a change in behaviour."
  },
  {
   "id": "families",
   "title": "Indian families pay more themselves than in peer countries (2023)",
   "type": "ranked",
   "series": [
    "oopeInternational"
   ],
   "method": "Out-of-pocket share of current health spending. It is measured differently from the National Health Accounts share, so the two charts do not print the same figure for India."
  },
  {
   "id": "gdp",
   "title": "India spends 3.3% of its economy on health (2023)",
   "type": "ranked",
   "series": [
    "healthSpendInternational"
   ],
   "method": "Public and private health spending together, as a share of GDP."
  },
  {
   "id": "budget",
   "title": "Union health budget",
   "series": [
    "healthBudget"
   ],
   "facts": [
    "pmjayBudget",
    "abdmBudget"
   ],
   "method": "Budget estimate of the Department of Health and Family Welfare only; states’ own health budgets, health research and AYUSH are not in it."
  },
  {
   "id": "abha",
   "title": "Digital health IDs and records linked to them",
   "type": "timeline",
   "series": [
    "abhaCreated",
    "healthRecordsLinked"
   ],
   "labels": [
    "Health IDs (ABHA)",
    "Health records linked"
   ],
   "facts": [
    "abdmFacilities"
   ],
   "method": "Running totals on the dates the government printed them, placed by date. Several are printed as “more than”."
  },
  {
   "id": "esanjeevani",
   "title": "Online doctor visits on eSanjeevani, the government service",
   "type": "timeline",
   "series": [
    "esanjeevani"
   ],
   "method": "Running total since launch, on the dates the government printed it, placed by date."
  },
  {
   "id": "devices",
   "title": "Medical devices: India imports more than twice what it exports",
   "series": [
    "deviceImports",
    "deviceExports"
   ],
   "labels": [
    "Imports",
    "Exports"
   ],
   "facts": [
    "deviceImportDependence",
    "deviceMakers"
   ],
   "method": "US dollars, as the government prints them."
  },
  {
   "id": "device-fdi",
   "title": "Foreign investment into medical devices",
   "series": [
    "deviceFdi"
   ],
   "facts": [
    "deviceFdiRule",
    "devicePli"
   ]
  },
  {
   "id": "premium",
   "title": "Health insurance premium collected",
   "series": [
    "healthPremium"
   ],
   "method": "General and standalone health insurers; personal accident and travel cover are left out."
  },
  {
   "id": "covered",
   "title": "People with health insurance",
   "series": [
    "livesCovered"
   ],
   "facts": [
    "pmjayCards"
   ],
   "method": "Policies of general and standalone health insurers, government schemes included. The regulator prints lakh; shown here in crore."
  }
 ],
 "keyFacts": [
  "pmjayAdmissions",
  "pmjayYear",
  "pmjayHospitals",
  "publicBeds",
  "deviceMarket",
  "deviceMarketStudy",
  "healthtechMarket",
  "deviceRegulation",
  "deviceLicensing",
  "dpdp"
 ]
});
