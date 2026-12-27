import React, { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { CheckCircle2, Mail, MessageCircle, Phone, Send } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { isValidEmail, isValidPhone } from '../utils/bookingValidation';

export const ContactSection: React.FC = () => {
  const { settings, submitContactEnquiry } = useApp();
  const prefersReduced = useReducedMotion();

  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedEnquiry, setSubmittedEnquiry] = useState<{
    id: string;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setFormError('');

    const cleanName = name.trim();
    const cleanMobile = mobile.trim();
    const cleanEmail = email.trim();
    const cleanMessage = message.trim();

    if (cleanName.length < 2) {
      setFormError('Please enter your full name.');
      return;
    }
    if (!isValidPhone(cleanMobile)) {
      setFormError('Please enter a valid 10 to 15 digit mobile number.');
      return;
    }
    if (cleanEmail && !isValidEmail(cleanEmail)) {
      setFormError('Please enter a valid email address.');
      return;
    }

    setIsSubmitting(true);
    try {
      const record = await submitContactEnquiry({
        name: cleanName,
        mobile: cleanMobile,
        email: cleanEmail,
        message: cleanMessage,
      });
      setSubmittedEnquiry({ id: record.id });
      setName('');
      setMobile('');
      setEmail('');
      setMessage('');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to submit enquiry. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const whatsappUrl = `https://wa.me/${settings.whatsappNumber}?text=${encodeURIComponent(
    'Hello CARINN SERVICES, I would like to enquire about a car rental / duty package.'
  )}`;

  return (
    <section id="contact" className="py-20 sm:py-28 bg-gradient-to-b from-[#F3ECE1] to-[#FAF6F0]">
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12">
          {/* Contact Details */}
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="lg:col-span-5 flex flex-col justify-between"
          >
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#C49A65] mb-3">
                Direct Concierge Desk
              </p>
              <h2 className="font-display font-bold text-3xl sm:text-4xl text-[#211A14] tracking-tight">
                Connect With Us
              </h2>
              <p className="mt-3 text-[#817466] text-sm sm:text-base leading-relaxed">
                Reach out directly for vehicle enquiries, duty tariffs, corporate tie-ups, or partnership opportunities across PAN India.
              </p>

              <div className="mt-8 space-y-4">
                <a
                  href={`tel:+91${settings.phone.replace(/^0/, '')}`}
                  className="glass-card-light rounded-2xl p-4 flex items-center gap-4 hover:border-[#C49A65]/60 transition-colors"
                >
                  <div className="h-11 w-11 rounded-xl bg-[#211A14] flex items-center justify-center shrink-0">
                    <Phone className="w-5 h-5 text-[#C49A65]" />
                  </div>
                  <div>
                    <span className="block text-[11px] uppercase tracking-wider text-[#817466]">
                      Call Now
                    </span>
                    <span className="font-display font-semibold text-base text-[#211A14]">
                      {settings.phone}
                    </span>
                  </div>
                </a>

                <div className="glass-card-light rounded-2xl p-4 flex items-start gap-4">
                  <div className="h-11 w-11 rounded-xl bg-[#211A14] flex items-center justify-center shrink-0">
                    <Mail className="w-5 h-5 text-[#C49A65]" />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <span className="block text-[11px] uppercase tracking-wider text-[#817466]">
                      Email Desks
                    </span>
                    <a
                      href={`mailto:${settings.primaryEmail}`}
                      className="block font-medium text-sm text-[#211A14] hover:text-[#C49A65] transition-colors break-all"
                    >
                      {settings.primaryEmail}
                    </a>
                    <a
                      href={`mailto:${settings.secondaryEmail}`}
                      className="block font-medium text-sm text-[#211A14] hover:text-[#C49A65] transition-colors break-all"
                    >
                      {settings.secondaryEmail}
                    </a>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-8 grid grid-cols-1 min-[360px]:grid-cols-2 sm:flex sm:flex-wrap gap-3">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="gold-glow-btn inline-flex items-center justify-center gap-2 px-4 sm:px-6 py-3 rounded-full bg-[#211A14] hover:bg-[#493323] text-[#FAF6F0] text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4 text-[#C49A65] shrink-0" />
                <span>WhatsApp Enquiry</span>
              </a>
              <a
                href={`mailto:${settings.primaryEmail}`}
                className="inline-flex items-center justify-center gap-2 px-4 sm:px-6 py-3 rounded-full border border-[#C49A65]/45 text-[#211A14] hover:bg-[#C49A65]/15 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <Mail className="w-4 h-4 text-[#C49A65] shrink-0" />
                <span>Email Us</span>
              </a>
            </div>
          </motion.div>

          {/* Contact Form */}
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="lg:col-span-7"
          >
            <div className="glass-card-light rounded-3xl p-6 sm:p-9">
              {submittedEnquiry ? (
                <div className="py-10 text-center">
                  <div className="h-14 w-14 rounded-full bg-[#C49A65]/20 text-[#211A14] flex items-center justify-center mx-auto mb-4">
                    <CheckCircle2 className="w-8 h-8 text-[#C49A65]" />
                  </div>
                  <h3 className="font-display font-bold text-2xl text-[#211A14]">
                    Enquiry Received
                  </h3>
                  <p className="mt-2 text-sm text-[#817466]">
                    Thank you for contacting CARINN SERVICES. Our team will reach out shortly.
                  </p>
                  <p className="mt-1.5 text-xs text-[#817466]">
                    Reference ID: <span className="font-semibold text-[#211A14]">{submittedEnquiry.id}</span>
                  </p>
                  <div className="mt-6 flex items-center justify-center">
                    <button
                      type="button"
                      onClick={() => setSubmittedEnquiry(null)}
                      className="px-6 py-2.5 rounded-full border border-[#C49A65]/40 text-[#211A14] hover:bg-[#C49A65]/15 text-xs font-semibold cursor-pointer transition-colors"
                    >
                      Send Another
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <h3 className="font-display font-bold text-xl text-[#211A14] mb-2">
                    Send an Enquiry
                  </h3>
                  {formError && (
                    <div
                      role="alert"
                      className="rounded-xl bg-red-50 border border-red-300 px-3.5 py-2.5 text-xs text-red-700 font-medium"
                    >
                      {formError}
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-semibold text-[#493323]">Full Name *</span>
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Your name"
                        className="rounded-xl bg-white border border-[#C49A65]/30 px-4 py-3 text-sm text-[#211A14] focus:outline-none focus:ring-2 focus:ring-[#C49A65]/50"
                      />
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-semibold text-[#493323]">Mobile Number *</span>
                      <input
                        type="tel"
                        required
                        value={mobile}
                        onChange={(e) => setMobile(e.target.value)}
                        placeholder="+91 98XXX XXXXX"
                        className="rounded-xl bg-white border border-[#C49A65]/30 px-4 py-3 text-sm text-[#211A14] focus:outline-none focus:ring-2 focus:ring-[#C49A65]/50"
                      />
                    </label>
                  </div>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-xs font-semibold text-[#493323]">Email Address</span>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="rounded-xl bg-white border border-[#C49A65]/30 px-4 py-3 text-sm text-[#211A14] focus:outline-none focus:ring-2 focus:ring-[#C49A65]/50"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-xs font-semibold text-[#493323]">Message / Requirement</span>
                    <textarea
                      rows={4}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Share your travel dates, city, preferred vehicle category, or partnership enquiry..."
                      className="rounded-xl bg-white border border-[#C49A65]/30 px-4 py-3 text-sm text-[#211A14] focus:outline-none focus:ring-2 focus:ring-[#C49A65]/50 resize-none"
                    />
                  </label>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="gold-glow-btn w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-xl bg-[#C49A65] hover:bg-[#d3aa74] disabled:opacity-50 text-[#211A14] font-semibold text-sm cursor-pointer transition-colors"
                  >
                    <Send className="w-4 h-4" />
                    <span>{isSubmitting ? 'Submitting...' : 'Submit Enquiry'}</span>
                  </button>
                </form>
              )}
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
};
