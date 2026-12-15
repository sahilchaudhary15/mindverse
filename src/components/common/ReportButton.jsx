import { useState } from 'react';
import { Flag } from 'lucide-react';
import Modal from '../ui/Modal.jsx';
import Button from '../ui/Button.jsx';
import { Select, Textarea } from '../ui/Input.jsx';
import useRequireAuth from './useRequireAuth.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { friendlyError } from '../../lib/api.js';
import { cn } from '../../lib/utils.js';
import { reportContent } from '../../services/socialService.js';

export const REPORT_REASONS = [
  { value: 'spam', label: 'Spam or scam' },
  { value: 'harassment', label: 'Harassment or hate' },
  { value: 'misinformation', label: 'Misleading information' },
  { value: 'inappropriate', label: 'Inappropriate content' },
  { value: 'other', label: 'Something else' },
];

/** Opens a short form and files a report. targetType: post | comment | theory | profile | community | message | scenario | mystery */
export default function ReportButton({ targetType, targetId, label = false, className }) {
  const { user } = useAuth();
  const guard = useRequireAuth();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('spam');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await reportContent(user.id, targetType, targetId, reason, details);
      toast('Thanks. A moderator will review this report.', 'success');
      setOpen(false);
      setDetails('');
    } catch (err) {
      toast(friendlyError(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        aria-label="Report"
        onClick={() => guard('report content') && setOpen(true)}
        className={cn('inline-flex items-center gap-1.5 mv-muted hover:text-rose-500 text-sm', className)}
      >
        <Flag className="w-4 h-4" />
        {label && <span>Report</span>}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="Report this">
        <form onSubmit={submit} className="space-y-3">
          <Select label="Reason" name="reason" value={reason} onChange={(e) => setReason(e.target.value)} options={REPORT_REASONS} />
          <Textarea
            label="Details (optional)"
            name="details"
            rows={3}
            maxLength={1000}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="Tell moderators what is wrong."
          />
          <p className="text-xs mv-muted">Reports are private. The person you report is not told who reported them.</p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" disabled={busy}>
              {busy ? 'Sending…' : 'Send report'}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
