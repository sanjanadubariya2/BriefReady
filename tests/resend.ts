import { Resend } from 'resend';

const resend = new Resend(process.env.RESEND_API_KEY);

async function sendTest(): Promise<void> {
  const { data, error } = await resend.emails.send({
    from: 'Hackathon App <onboarding@resend.dev>',
    to: ['YOUR_RESEND_ACCOUNT_EMAIL@gmail.com'],
    subject: 'Resend TypeScript test is working!',
    html: '<p>Your TypeScript hackathon email setup is live.</p>',
  });

  if (error) {
    console.error('Failed:', error);
    return;
  }

  console.log('Sent:', data);
}

sendTest();