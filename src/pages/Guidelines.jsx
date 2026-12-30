import { Link } from 'react-router-dom';
import { BookOpen, Flag, Heart, ShieldCheck, Ban, Eye, MessageSquareWarning } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader.jsx';
import Card from '../components/ui/Card.jsx';

const SECTIONS = [
  {
    icon: Heart,
    title: 'Be curious and kind',
    points: [
      'Disagree with ideas, never attack people. Debate the claim, not the person.',
      'Assume good faith. Most questions here start with "what if", so give people room to wonder.',
      'Credit your sources. Label theories, hypotheses and fiction honestly: they are never presented as verified fact.',
    ],
  },
  {
    icon: Ban,
    title: 'Not allowed',
    points: [
      'Harassment, threats, hate or targeting of a person or group.',
      'Spam: repeated posts or comments, link dumping, scams or fake engagement.',
      'Impersonation of other people, of MINDVERSE staff, or names built to look like them.',
      'Sexual content involving minors, graphic violence, or content that promotes self-harm.',
      'Sharing private information about someone else, including private messages without their consent.',
    ],
  },
  {
    icon: Eye,
    title: 'Privacy',
    points: [
      'Private accounts only share posts with approved followers.',
      'Private communities are visible only to approved members.',
      'You choose who can message you and who can comment on or like your content.',
      'Direct messages are private to the people in the conversation. Moderators can only read a message after someone reports it.',
    ],
  },
  {
    icon: Flag,
    title: 'Reporting and moderation',
    points: [
      'Use the flag button on posts, comments, profiles, communities and messages to report them.',
      'Moderators review reports, record the reason for every action, and can remove content or suspend accounts.',
      'Every administrator action is written to an audit log that cannot be edited.',
      'Community owners and moderators can also remove posts and members inside their own community.',
    ],
  },
  {
    icon: ShieldCheck,
    title: 'Staying safe',
    points: [
      'Block anyone who bothers you. They will not be able to follow, message or interact with you.',
      'Do not share your own private information, such as your phone number, home address, email, school or social media accounts, in posts, comments, your bio or private chats.',
      'Keep your identity private.',
      'Never share your password. MINDVERSE staff will never ask for it.',
      'MINDVERSE does not ask you to pay anyone or install anything. Report anyone who does.',
    ],
  },
  {
    icon: MessageSquareWarning,
    title: 'Consequences',
    points: [
      'Content that breaks these rules is removed. Repeated or serious violations lead to a suspended account.',
      'If you think a decision was wrong, tell a moderator through a report on your own content or profile.',
    ],
  },
];

export default function Guidelines() {
  return (
    <div className="max-w-3xl">
      <PageHeader icon={BookOpen} title="Community guidelines" subtitle="MINDVERSE is a place to explore ideas together. These rules keep it welcoming." />
      <div className="space-y-4">
        {SECTIONS.map(({ icon: Icon, title, points }) => (
          <Card key={title}>
            <h2 className="font-semibold flex items-center gap-2 mb-2">
              <Icon className="w-4 h-4 text-brand-purple" /> {title}
            </h2>
            <ul className="list-disc pl-5 space-y-1.5 text-sm mv-muted">
              {points.map((p) => <li key={p}>{p}</li>)}
            </ul>
          </Card>
        ))}
      </div>
      <p className="text-sm mv-muted mt-5">
        Manage your own controls in <Link to="/settings" className="text-brand-purple">Privacy &amp; safety</Link>.
      </p>
    </div>
  );
}
