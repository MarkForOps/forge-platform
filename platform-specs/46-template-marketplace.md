# AGENT SPEC: Template Marketplace
**Agent Name:** marketplace-agent
**Reads:** existing platform UI + database + project structure
**Writes:** Marketplace UI, template packaging, template purchase + clone flow
**Depends On:** 09-backend-api.md, 10-database.md, 18-creator-payouts.md complete

---

## What This Builds

Designers sell or share their completed game as a template.
Other designers buy it and get a pre-configured starting point —
working game engine, art style, level structure, monetization setup.
Creator gets 70% of each sale (platform takes 30%).

---

## Step 1: Database Schema

Add to Prisma schema:

```prisma
model MarketplaceTemplate {
  id            String   @id @default(cuid())
  projectId     String                        // Source project
  creatorId     String
  title         String
  description   String
  genre         String
  previewImages String[]                      // S3 URLs of screenshots
  previewVideoUrl String?
  price         Float    @default(0)          // 0 = free
  currency      String   @default("USD")
  tags          String[]
  downloads     Int      @default(0)
  rating        Float?
  ratingCount   Int      @default(0)
  isApproved    Boolean  @default(false)      // Requires platform review
  isPublished   Boolean  @default(false)
  publishedAt   DateTime?
  createdAt     DateTime @default(now())

  purchases     TemplatePurchase[]

  @@index([genre, isPublished])
  @@index([price, isPublished])
  @@index([downloads])
}

model TemplatePurchase {
  id          String              @id @default(cuid())
  templateId  String
  template    MarketplaceTemplate @relation(fields: [templateId], references: [id])
  buyerId     String
  amount      Float
  creatorPct  Float               @default(0.70)
  creatorEarned Float
  newProjectId String?            // The cloned project ID
  purchasedAt DateTime            @default(now())

  @@index([buyerId])
  @@index([templateId])
}
```

---

## Step 2: Template Packaging API

Add to `apps/api/src/routes/marketplace.routes.ts`:

```typescript
/**
 * POST /marketplace/submit
 * Creator submits their game as a marketplace template.
 * Platform reviews before making it publicly visible.
 */
router.post("/submit", requireAuth, async (req, res, next) => {
  try {
    const { projectId, title, description, price, tags } = req.body;

    // Verify requester owns this project
    const project = await prisma.project.findFirst({
      where: { id: projectId, userId: req.userId }
    });
    if (!project) return res.status(404).json({ error: "Project not found" });

    // Package the project as a template
    // This copies the GDD, level structure, and config (not user-specific data)
    const templatePackage = await packageProject(projectId);

    // Upload template package to S3
    const s3Key = `templates/${projectId}/template.json`;
    await s3.putObject({
      Bucket: process.env.AWS_S3_BUCKET!,
      Key: s3Key,
      Body: JSON.stringify(templatePackage),
    });

    const template = await prisma.marketplaceTemplate.create({
      data: {
        projectId,
        creatorId: req.userId!,
        title,
        description,
        genre: project.genre,
        price: parseFloat(price) || 0,
        tags: tags ?? [],
        previewImages: project.storeScreenshots ?? [],
        isApproved: false,        // Pending review
        isPublished: false,
      }
    });

    res.json({
      template,
      message: "Template submitted for review. Approved templates appear in the marketplace within 48 hours."
    });
  } catch (err) { next(err); }
});

/**
 * GET /marketplace — browse templates
 */
router.get("/", async (req, res, next) => {
  try {
    const { genre, maxPrice, sort = "downloads", page = "1" } = req.query as Record<string,string>;
    const PAGE_SIZE = 20;

    const templates = await prisma.marketplaceTemplate.findMany({
      where: {
        isPublished: true,
        isApproved: true,
        ...(genre ? { genre } : {}),
        ...(maxPrice ? { price: { lte: parseFloat(maxPrice) } } : {}),
      },
      orderBy: sort === "newest" ? { publishedAt: "desc" }
             : sort === "price"  ? { price: "asc" }
             : { downloads: "desc" },
      skip: (parseInt(page) - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true, title: true, description: true, genre: true,
        price: true, downloads: true, rating: true,
        previewImages: true, tags: true, creatorId: true,
      }
    });

    res.json({ templates });
  } catch (err) { next(err); }
});

/**
 * POST /marketplace/:id/purchase — buy or clone a template
 */
router.post("/:id/purchase", requireAuth, async (req, res, next) => {
  try {
    const template = await prisma.marketplaceTemplate.findUnique({
      where: { id: req.params.id }
    });
    if (!template || !template.isPublished) {
      return res.status(404).json({ error: "Template not found" });
    }

    // Handle payment for paid templates
    if (template.price > 0) {
      // Process via Stripe — create payment intent
      const paymentIntent = await stripe.paymentIntents.create({
        amount: Math.round(template.price * 100),
        currency: template.currency.toLowerCase(),
        metadata: { templateId: template.id, buyerId: req.userId! },
      });
      return res.json({ requiresPayment: true, clientSecret: paymentIntent.client_secret });
    }

    // Free template — clone immediately
    const newProjectId = await cloneTemplate(template, req.userId!);

    await prisma.marketplaceTemplate.update({
      where: { id: template.id },
      data: { downloads: { increment: 1 } }
    });

    await prisma.templatePurchase.create({
      data: {
        templateId: template.id,
        buyerId: req.userId!,
        amount: 0,
        creatorEarned: 0,
        newProjectId,
      }
    });

    res.json({ newProjectId, message: "Template cloned to your dashboard" });
  } catch (err) { next(err); }
});

/** Clone a template project into a new project for the buyer */
async function cloneTemplate(template: any, buyerId: string): Promise<string> {
  const projectId = `template-clone-${Date.now()}`;

  // Fetch template package from S3
  const s3Obj = await s3.getObject({
    Bucket: process.env.AWS_S3_BUCKET!,
    Key: `templates/${template.projectId}/template.json`,
  });
  const pkg = JSON.parse(await s3Obj.Body!.transformToString());

  // Create new project for buyer
  await prisma.project.create({
    data: {
      id: projectId,
      userId: buyerId,
      title: `${template.title} (copy)`,
      genre: template.genre,
      status: "DRAFT",
      fromTemplateId: template.id,
    }
  });

  // Write template data to new project folder on S3
  await s3.putObject({
    Bucket: process.env.AWS_S3_BUCKET!,
    Key: `projects/${projectId}/gdd.json`,
    Body: JSON.stringify(pkg.gdd),
  });

  return projectId;
}

async function packageProject(projectId: string): Promise<object> {
  // Read GDD, level structure, scoring config, style guide
  // Strip: analytics data, player saves, personal info
  const gdd = await fetchFromS3(`projects/${projectId}/gdd.json`);
  return { gdd, packagedAt: new Date().toISOString() };
}
```

---

## Step 3: Marketplace UI

Write `apps/web/src/pages/Marketplace.tsx`:

```tsx
export function Marketplace() {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [genre, setGenre] = useState("all");

  useEffect(() => {
    const params = genre === "all" ? "" : `?genre=${genre}`;
    api.get(`/marketplace${params}`).then(r => setTemplates(r.data.templates));
  }, [genre]);

  const GENRES = ["all","platformer","runner","match-3","puzzle","idle","card","trivia"];

  return (
    <div className="min-h-screen bg-gray-950 text-white p-6">
      <h1 className="text-2xl font-bold mb-2">Template Marketplace</h1>
      <p className="text-gray-400 text-sm mb-6">
        Start from a proven game — customize it and publish as your own.
      </p>

      {/* Genre filter */}
      <div className="flex gap-2 flex-wrap mb-6">
        {GENRES.map(g => (
          <button key={g}
            onClick={() => setGenre(g)}
            className={`px-3 py-1.5 rounded-full text-sm capitalize transition-colors ${
              genre === g
                ? "bg-orange-500 text-white"
                : "bg-gray-800 text-gray-400 hover:text-white"
            }`}
          >
            {g}
          </button>
        ))}
      </div>

      {/* Template grid */}
      <div className="grid grid-cols-2 gap-4">
        {templates.map(t => (
          <div key={t.id}
            className="bg-gray-900 border border-gray-800 rounded-2xl overflow-hidden">
            {t.previewImages[0] && (
              <img src={t.previewImages[0]} alt={t.title}
                className="w-full h-40 object-cover" />
            )}
            <div className="p-4">
              <div className="flex items-start justify-between mb-1">
                <h3 className="font-semibold text-sm">{t.title}</h3>
                <span className="font-bold text-orange-400 text-sm">
                  {t.price === 0 ? "Free" : `$${t.price}`}
                </span>
              </div>
              <p className="text-xs text-gray-400 mb-3 leading-relaxed line-clamp-2">
                {t.description}
              </p>
              <div className="flex items-center justify-between">
                <span className="text-xs text-gray-500">
                  {t.downloads} downloads
                </span>
                <button
                  onClick={() => window.location.href = `/marketplace/${t.id}`}
                  className="text-xs bg-gray-800 hover:bg-gray-700
                             px-3 py-1.5 rounded-lg transition-colors"
                >
                  Preview →
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
```

---

## Completion Status

Write `marketplace-agent-complete.json`:
```json
{
  "agent": "marketplace-agent",
  "status": "complete",
  "timestamp": "{ISO timestamp}",
  "tablesAdded": ["MarketplaceTemplate", "TemplatePurchase"],
  "revenueShare": "Creator 70% / Platform 30%",
  "freeTemplates": true,
  "paidTemplates": true,
  "approvalRequired": "Platform reviews before publishing",
  "cloneFlow": "S3-backed template package cloned into new project"
}
```
