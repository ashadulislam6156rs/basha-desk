This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Tenant Roles & Permissions — workflow

এই অংশটি tenant workspace-এর **Owner** তার staff-দের access ঠিক করতে ব্যবহার করবেন। নিচের diagram-টি UI-র প্রস্তাবিত flow; tenant role/permission backend API আছে, কিন্তু বর্তমান Settings page-এ UI এখনো `Coming Soon`।

```mermaid
flowchart LR
    A[Workspace dashboard] --> B[Settings]
    B --> C{কী করতে চান?}
    C -->|কাকে access দেব| D[Team members]
    C -->|নতুন access role বানাব| E[Roles & permissions]

    E --> F[New role]
    F --> G[নাম, code ও description দিন]
    G --> H[ঐচ্ছিক: system role থেকে শুরু]
    H --> I[Permission matrix]
    I --> J[Module বাছুন]
    J --> K[View · Create · Edit · Delete · অন্যান্য action]
    K --> L{এই permission দেওয়ার অধিকার আছে?}
    L -->|না| M[অনুমতি না থাকলে save হবে না]
    L -->|হ্যাঁ| N[Role save]
    N --> O[Team members-এ ফিরে যান]

    D --> P[Member বাছুন]
    O --> P
    P --> Q[Role assign করুন]
    Q --> R{কোন property-তে কাজ করবে?}
    R -->|সব property| S[সব property scope]
    R -->|নির্দিষ্ট property| T[Property নির্বাচন]
    S --> U[Save access]
    T --> U
    U --> V[পরিবর্তন tenant audit log-এ লেখা হয়]

    classDef brand fill:#e9f1ef,stroke:#114f4d,color:#114f4d
    classDef action fill:#114f4d,stroke:#114f4d,color:#ffffff
    classDef guard fill:#fff4df,stroke:#e6a34b,color:#3b2b15
    class A,B,D,E,F,G,H,I,J,K,N,O,P,Q,R,S,T,U,V brand
    class C action
    class L,M guard
```

### সহজ করে

1. **Role তৈরি:** Owner `Settings → Roles & permissions → New role` খুলে নাম দেন; যেমন “Property Supervisor”.
2. **Access বাছাই:** permission matrix-এ প্রতিটি module-এর পাশে action tick করেন। যেমন `Property: View + Edit`, `Renter: View`, `Invoice: View`।
3. **Role সংরক্ষণ:** শুধু নিজের দেওয়ার অধিকার থাকা permission-ই grant করা যাবে। System role edit/delete করা যাবে না; কোনো user বা invite role ব্যবহার করলে সেটি delete করা যাবে না।
4. **Member-কে assign:** `Team members` থেকে staff বেছে role দেন, তারপর সব property অথবা নির্দিষ্ট property scope বেছে save করেন।
5. **নিরাপত্তা:** permission server-এও যাচাই হয়, শুধু UI লুকিয়ে রাখা নয়। শেষ active Workspace Owner-কে demote/deactivate করা যাবে না; পরিবর্তনগুলো tenant audit log-এ রাখা হয়।

> **বর্তমান অবস্থা:** backend-এ tenant permissions, custom role create/edit/delete, member role/scope assignment ও invite API আছে। Tenant Settings UI এখনো তৈরি হয়নি। এই diagram UI তৈরির সময় intended workflow বোঝায়।

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
npm run dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
