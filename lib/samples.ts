export const SAMPLES = [
  {
    label: "Bakery website",
    text: "Hi! Need a modern website for my bakery. Simple, 4-5 pages, online orders maybe. Budget flexible but need it ASAP. Will send photos later.",
  },
  {
    label: "Modern website",
    text: "Build a modern website quickly",
  },
  {
    label: "Online store",
    text: "Hi! I want an online store like Etsy for my handmade candles. Need it live by 15 January, budget is around Rs 40,000. I will send the product photos. Payments through UPI and cards please.",
  },
  {
    label: "Logo",
    text: "Need a simple logo ASAP for my cafe, something clean and modern. We'll use it on the menu and Instagram.",
  },
  {
    label: "Fix my app",
    text: "Fix my app, it's slow. Users keep complaining that checkout takes forever on Android.",
  },
] as const;

/** Sample messages per persona, shown on the input page once the user has a work profile. */
export const ROLE_SAMPLES: Record<import("./work-profile").RoleKey, { label: string; text: string }[]> = {
  developer: [
    SAMPLES[0],
    { label: "Modern app", text: "Build a modern site and app quickly. Users should log in and see their orders. We use Razorpay." },
    SAMPLES[4],
  ],
  product_designer: [
    { label: "Clean and premium", text: "Make our app look clean and premium. It's a fitness tracker, maybe 10-12 screens. Need it for the investor demo next week." },
    { label: "Dashboard redesign", text: "Our admin dashboard looks dated. Can you redesign it? Should work on tablets too." },
  ],
  brand_designer: [
    SAMPLES[3],
    { label: "Pitch deck", text: "Need a pitch deck designed for our seed round, around 15 slides, something bold. We have a logo but no brand guide." },
    { label: "Social posts", text: "Can you make 10 Instagram posts for our Diwali sale? Use our colours. Need them by Friday." },
  ],
  writer: [
    { label: "Blog articles", text: "Need 4 blog articles about personal finance for young professionals. Keep it simple and engaging. Good for SEO." },
    { label: "Website copy", text: "Write the copy for our new website, home, about and services. Make it sound premium." },
  ],
  video: [
    { label: "Engaging edit", text: "Edit this to look engaging ASAP. Footage link: drive folder. It's for our launch. Add some trending music." },
    { label: "YouTube video", text: "Need my 40 min podcast cut into a YouTube video and a few reels every week." },
  ],
  automation: [
    { label: "Zapier workflow", text: "Can you automate our leads? When someone fills the Typeform, add them to HubSpot and send a WhatsApp message." },
    { label: "Bubble app", text: "Build a simple booking app on Bubble for our salon. Customers book, we get notified." },
  ],
  marketing: [
    { label: "Launch campaign", text: "We're launching a new skincare line next month. Need a social campaign and some ads. Target young women." },
    { label: "Posting calendar", text: "Handle our Instagram and LinkedIn for 3 months. Post regularly, make it look good." },
  ],
  internal: [
    { label: "Churn dashboard", text: "Pull a quick dashboard on user churn for the leadership meeting." },
    { label: "Event one-pager", text: "Need a one-pager for tomorrow's event. Sales will share it with clients." },
    { label: "Access request", text: "Can you give the new marketing interns access to the CRM and set up a script to export leads every week?" },
  ],
  events: [
    { label: "Wedding", text: "Planning a wedding in Udaipur in February. Around 200-250 guests. We want it elegant. What would it cost?" },
    { label: "Product launch", text: "We need an event for our product launch in Bangalore, some press, some customers. Mid-March." },
  ],
  consultant: [
    { label: "HR policies", text: "We're a 30-person startup and need help setting up HR policies. Can we talk next week?" },
    { label: "Growth coaching", text: "Looking for a business coach to help me grow my agency. Not sure how many sessions." },
  ],
};
