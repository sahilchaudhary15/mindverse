import { Link } from 'react-router-dom';
import { ShieldCheck, FileText } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader.jsx';
import Card from '../components/ui/Card.jsx';

const CONTACT = 'chaudharysahil1507@gmail.com';
const UPDATED = '26 December 2026';

function LegalPage({ icon, title, subtitle, sections, other }) {
  return (
    <div className="max-w-3xl mx-auto">
      <PageHeader icon={icon} title={title} subtitle={subtitle} />
      <p className="text-xs mv-muted mb-4">Last updated: {UPDATED}</p>
      <div className="space-y-4">
        {sections.map(({ title: t, points }) => (
          <Card key={t}>
            <h2 className="font-semibold mb-2">{t}</h2>
            <ul className="list-disc pl-5 space-y-1.5 text-sm mv-muted">
              {points.map((p) => <li key={p}>{p}</li>)}
            </ul>
          </Card>
        ))}
      </div>
      <p className="text-sm mv-muted mt-5">
        Questions? Email <a className="text-brand-purple" href={`mailto:${CONTACT}`}>{CONTACT}</a>. See also{' '}
        <Link to={other.to} className="text-brand-purple">{other.label}</Link> and the{' '}
        <Link to="/guidelines" className="text-brand-purple">community guidelines</Link>.
      </p>
    </div>
  );
}

export function PrivacyPolicy() {
  return (
    <LegalPage
      icon={ShieldCheck}
      title="Privacy Policy"
      subtitle="What MINDVERSE collects, why, and the choices you have."
      other={{ to: '/terms', label: 'Terms of Service' }}
      sections={[
        {
          title: 'What we collect',
          points: [
            'Account details: your email address, username and password. Passwords are handled by our sign-in provider and are never visible to us in plain text.',
            'Profile details you add: display name, bio, profile picture or avatar.',
            'Things you create: posts, comments, theories, community activity, quiz and mystery progress, XP and achievements.',
            'Private messages and images you send in chats.',
            'Basic technical data needed to run the app, such as your language and theme choice, which is saved on your device.',
          ],
        },
        {
          title: 'How we use it',
          points: [
            'To run MINDVERSE: sign you in, show your profile and posts, deliver messages, and track your progress.',
            'To send account emails such as verification and password reset.',
            'To keep the community safe: handle reports, enforce the guidelines and prevent spam.',
            'We do not sell your data and we do not show third-party ads.',
          ],
        },
        {
          title: 'Who can see what',
          points: [
            'Your username, profile, public posts, comments and progress can be seen by other users, subject to your privacy settings.',
            'Private chats are visible only to the people in the conversation. Admins and moderators cannot browse chats. A message becomes visible to staff only when someone reports it.',
            'Your email address is not shown on your public profile.',
            'You can control who can message you or interact with your content in Settings, Privacy and safety.',
          ],
        },
        {
          title: 'Services we rely on',
          points: [
            'Supabase stores our database, files and sign-in data.',
            'Vercel hosts the website.',
            'Brevo delivers our emails (verification and password reset).',
            'These providers process data only to provide their service to us.',
          ],
        },
        {
          title: 'Your choices and deletion',
          points: [
            'You can edit your profile, change your privacy settings and delete your own posts and comments at any time.',
            `To delete your account and personal data, email ${CONTACT} from your registered email address. We will handle the request within a reasonable time.`,
            'Some records may be kept where needed for safety, for example reports about abuse.',
          ],
        },
        {
          title: 'Security and children',
          points: [
            'We use access rules in the database so users can only reach data they are allowed to see. No system is perfectly secure, so please use a strong, unique password.',
            'MINDVERSE is not meant for children under 13. If you believe a child has signed up, contact us and we will remove the account.',
          ],
        },
        {
          title: 'Changes',
          points: ['We may update this policy as the app grows. The date above shows the latest version. Continuing to use MINDVERSE means you accept the updated policy.'],
        },
      ]}
    />
  );
}

export function TermsOfService() {
  return (
    <LegalPage
      icon={FileText}
      title="Terms of Service"
      subtitle="The simple rules for using MINDVERSE."
      other={{ to: '/privacy', label: 'Privacy Policy' }}
      sections={[
        {
          title: 'Using MINDVERSE',
          points: [
            'You must be at least 13 years old to create an account.',
            'Give accurate account details and keep your password safe. You are responsible for activity on your account.',
            'One person, one account. Do not impersonate others.',
          ],
        },
        {
          title: 'Your content',
          points: [
            'You own what you post. By posting, you allow MINDVERSE to display it to other users inside the app.',
            'Only post things you have the right to share. Do not post other people\'s private information.',
            'Theories, hypotheses and fiction must be labelled honestly. They are not verified fact.',
          ],
        },
        {
          title: 'What is not allowed',
          points: [
            'Harassment, hate, threats, spam, scams and fake engagement.',
            'Sexual content involving minors, graphic violence or content promoting self-harm.',
            'Trying to break, overload or bypass the security of the app, or accessing other people\'s data.',
            'The full list is in the community guidelines.',
          ],
        },
        {
          title: 'Moderation',
          points: [
            'Admins and moderators may hide or remove content and warn, suspend or ban accounts that break these terms or the guidelines.',
            'Moderator and admin actions on content are recorded.',
            'You can report content from the app. Reports are reviewed by staff.',
          ],
        },
        {
          title: 'Learning content and no advice',
          points: [
            'Scenarios, discoveries, mysteries and quizzes are for curiosity and fun. They are not professional, medical, legal or financial advice.',
          ],
        },
        {
          title: 'Service and liability',
          points: [
            'MINDVERSE is provided as is. We try to keep it running but cannot promise it will always be available or error free.',
            'We may change or stop features, and may update these terms. Continuing to use the app means you accept the new terms.',
          ],
        },
      ]}
    />
  );
}
