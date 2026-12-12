import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowRight, BookOpen, Check, ChevronDown, Code2, GraduationCap, Menu, Sparkles, X } from 'lucide-react';

const navMenus = {
  Features: ['Courses & batches', 'Classrooms', 'Exams & assessments', 'Clay — AI assistant', 'Secure video', 'Drive', 'Learning paths', 'CodeLoop', 'Gamification', 'Monetization & billing'],
  Creators: ['Solo creators', 'Teachers', 'Coaching academies', 'Schools', 'Colleges & institutes', 'Corporate training'],
  Institutions: ['Classory for Schools', 'Classory for Universities', 'Enterprise plans'],
  Company: ['About', 'Contact', 'Privacy', 'Terms'],
};

const features = [
  { icon: Sparkles, title: 'Clay AI', text: 'An AI teaching assistant on every plan. Generate questions, build lessons and answer student doubts.' },
  { icon: BookOpen, title: 'Courses that scale', text: 'Sell self-paced courses or run cohort batches, all on your own brand.' },
  { icon: GraduationCap, title: 'Exams & classrooms', text: 'Question banks, timed exams, auto-grading and a room for every batch.' },
  { icon: Code2, title: 'CodeLoop', text: 'In-browser coding practice with autograding and leaderboards.' },
];

export const LandingPage: React.FC = () => {
  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [role, setRole] = useState('Creator');
  const [topic, setTopic] = useState('Python for beginners');
  const [priceYearly, setPriceYearly] = useState(true);

  const signupUrl = `/signup?role=${encodeURIComponent(role)}&topic=${encodeURIComponent(topic)}`;
  return (
    <main className="marketing-site">
      <header className="marketing-header">
        <Link to="/" className="marketing-brand" aria-label="Classory home"><span className="brand-icon"><GraduationCap size={21}/></span><span>classory<span className="brand-dot">.</span></span></Link>
        <nav className={`marketing-nav ${mobileMenu ? 'is-open' : ''}`} aria-label="Main navigation">
          <a href="#home" className="nav-home">Home</a>
          {Object.entries(navMenus).map(([name, items]) => <div className="nav-menu-wrap" key={name}>
            <button className={`nav-menu-trigger ${activeMenu === name ? 'active' : ''}`} onClick={() => setActiveMenu(activeMenu === name ? null : name)} aria-expanded={activeMenu === name}>{name}<ChevronDown size={14}/></button>
            {activeMenu === name && <div className="nav-dropdown">{items.map((item, i) => <a key={item} href={name === 'Features' ? '#features' : name === 'Company' ? '#footer' : '#pricing'} onClick={() => { setActiveMenu(null); setMobileMenu(false); }}><span>{item}</span>{i < 3 && name === 'Features' && <ArrowRight size={13}/>}</a>)}</div>}
          </div>)}
          <a href="#pricing" onClick={() => setMobileMenu(false)}>Pricing</a>
          <a href="#about" onClick={() => setMobileMenu(false)}>About</a>
        </nav>
        <div className="header-actions"><Link className="login-link" to="/login">Log in</Link><Link className="button button-dark header-cta" to={signupUrl}>Start free trial <ArrowRight size={15}/></Link></div>
        <button className="mobile-menu-button" aria-label={mobileMenu ? 'Close menu' : 'Open menu'} onClick={() => setMobileMenu(!mobileMenu)}>{mobileMenu ? <X/> : <Menu/>}</button>
      </header>

      <section className="hero-section" id="home">
        <div className="hero-copy">
          <div className="announcement"><span className="announcement-dot"/> Clay, your AI teaching partner, comes with every plan <ArrowRight size={13}/></div>
          <h1>Every educator deserves <em>world-class tools.</em></h1>
          <p className="hero-lede">Courses, classrooms, auto-checked tests and Clay, an AI tutor that explains.</p>
          <div className="setup-steps"><span className="step-active"><b>1</b> Pick who you are</span><i/><span><b>2</b> Type what you teach</span><i/><span><b>3</b> See your sample below</span></div>
          <div className="workspace-builder">
            <div className="role-selectors" role="tablist" aria-label="Choose your educator type">{['Creator', 'Academy', 'School', 'University'].map((item, i) => <button role="tab" aria-selected={role === item} className={role === item ? 'selected' : ''} key={item} onClick={() => setRole(item)}><strong>{item}</strong><small>{['Sell your courses', 'Batches, mocks, fees', 'Practice and reports', 'Placement, coding'][i]}</small></button>)}</div>
            <form className="topic-form" onSubmit={e => { e.preventDefault(); window.location.href = signupUrl; }}>
              <label htmlFor="teach-topic">I teach</label><div className="topic-input-row"><input id="teach-topic" value={topic} onChange={e => setTopic(e.target.value)} placeholder="What do you teach?"/><button type="submit" className="button button-green">Build it <ArrowRight size={15}/></button></div>
              <div className="topic-suggestions"><span>Try:</span>{['Python for beginners', 'UI design', 'Carnatic vocals', 'Placement aptitude'].map(value => <button type="button" key={value} onClick={() => setTopic(value)}>{value}</button>)}</div>
            </form>
          </div>
        </div>

        <div className="hero-preview-wrap">
          <div className="preview-domain"><span className="domain-lock">●</span>{(topic.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'your-academy')}.classory.app <span className="preview-live">LIVE PREVIEW</span></div>
          <div className="academy-preview">
            <div className="preview-topbar"><div className="preview-brand"><span className="preview-logo">{topic.slice(0,1).toUpperCase()}</span><strong>{topic}</strong></div><span className="preview-avatar">AR</span></div>
            <div className="preview-content">
              <div className="preview-greeting"><small>YOUR LEARNING SPACE</small><h2>Your next big idea<br/>starts here.</h2><p>Learn at your pace, with a little help from Clay.</p><button className="preview-button">Explore courses <ArrowRight size={13}/></button></div>
              <div className="course-preview"><div className="course-art"><span>01</span><div className="course-orbit orbit-one"/><div className="course-orbit orbit-two"/><BookOpen size={34}/></div><div className="course-label">FEATURED COURSE</div><strong>{topic}</strong><div className="course-meta">12 lessons <span>·</span> Beginner</div><div className="course-progress"><span/></div></div>
            </div>
            <div className="preview-footer"><span><Check size={12}/> Built around your teaching</span><span>Powered by <b>classory.</b></span></div>
          </div>
          <div className="preview-note"><Sparkles size={15}/><span><b>Your brand, front and center.</b><br/>A workspace that feels like yours.</span></div>
        </div>
        <a className="hero-scroll" href="#proof"><span>Scroll to explore</span><ArrowDown size={15}/></a>
      </section>

      <section className="proof-strip" id="proof"><div className="proof-intro"><span className="eyebrow">BUILT IN INDIA, FOR EDUCATORS EVERYWHERE</span><h2>One home for everything you teach.</h2></div><div className="proof-stat"><strong>50<span>+</span></strong><small>tools in one login</small></div><div className="proof-stat"><strong>18</strong><small>question types</small></div><div className="proof-stat"><strong>4K</strong><small>secure video</small></div><div className="proof-stat"><strong>UPI</strong><small>Autopay & GST invoices</small></div></section>

      <section className="features-section" id="features"><div className="section-heading"><span className="eyebrow">EVERYTHING, INCLUDED</span><h2>A complete academy in one workspace</h2><p>From your first course to a full institution — the tools scale with you, and the data lives in one place.</p></div><div className="feature-grid">{features.map(({icon: Icon,title,text},i)=><article className={`feature-card feature-card-${i+1}`} key={title}><span className="feature-icon"><Icon size={20}/></span><h3>{title}</h3><p>{text}</p><a href="#pricing">Explore {title.toLowerCase()} <ArrowRight size={14}/></a><div className="feature-art" aria-hidden="true"><span/><span/><span/></div></article>)}</div></section>

      <section className="ownership-section" id="about"><div className="ownership-copy"><span className="eyebrow">THE CLASSORY EDGE</span><h2>Your academy belongs to you.</h2><p>Your brand, your students and your data stay yours on every plan. This is what an educator-first platform actually looks like.</p><Link to={signupUrl} className="button button-dark">Start selling on your brand <ArrowRight size={15}/></Link></div><div className="ownership-list">{[['Your domain. Your logo. Your login screen.','Your academy lives at yourname.classory.app, with your logo and colours on every screen.'],['Your students','Learners join your academy, not a marketplace. You keep the relationship and the list.'],['Your money','Connect your own Razorpay and every sale settles to your account.'],['Clay AI, included','An AI teaching assistant from day one. Generate questions, build lessons, answer doubts.']].map(([title,desc],i)=><article key={title}><span>0{i+1}</span><div><h3>{title}</h3><p>{desc}</p></div><Check size={18}/></article>)}</div></section>

      <section className="pricing-section" id="pricing"><div className="section-heading"><span className="eyebrow">SIMPLE, RUPEE PRICING</span><h2>Start small. Upgrade when you grow.</h2><p>One clear subscription in rupees, from ₹1,499/mo. No setup fee, cancel anytime.</p><div className="billing-switch"><button className="active">₹ INR</button><button>$ USD</button><span className="switch-divider"/><button className={priceYearly ? 'active' : ''} onClick={() => setPriceYearly(true)}>Annual</button><button className={!priceYearly ? 'active' : ''} onClick={() => setPriceYearly(false)}>Monthly</button></div></div><div className="pricing-grid">{[['Hobby','The teacher toolkit for everyday classes.',priceYearly?'₹1,499':'₹1,999','5,000 AI credits · 50 GB video'],['Pro','The full toolkit for active educators.',priceYearly?'₹7,499':'₹9,999','25,000 AI credits · 250 GB video'],['Academy','Best for growing institutes.',priceYearly?'₹14,999':'₹19,999','40,000 AI credits · 500 GB video']].map(([name,desc,price,usage],i)=><article className={`price-card ${i===1?'recommended':''}`} key={name}>{i===1&&<span className="recommended-tag">MOST POPULAR</span>}<h3>{name}</h3><p>{desc}</p><div className="price-value">{price}<small>/mo</small></div><span className="gst">+ 18% GST · billed {priceYearly?'annually':'monthly'}</span><div className="price-usage">{usage}</div><ul><li><Check size={15}/> Unlimited learners</li><li><Check size={15}/> Courses, classrooms & exams</li><li><Check size={15}/> Clay AI teaching assistant</li><li><Check size={15}/> Your own branded workspace</li></ul><Link className={`button ${i===1?'button-green':'button-outline'}`} to={signupUrl}>Start 14-day free trial <ArrowRight size={14}/></Link></article>)}</div></section>

      <section className="faq-section"><div><span className="eyebrow">QUESTIONS, ANSWERED</span><h2>Everything you might ask.</h2><p>Need a hand? <a href="mailto:hello@classory.app">Talk to our team</a></p></div><div className="faq-list">{[['Does Classory take a cut of my course sales?','Bring your own payment gateway and sales settle straight to your bank with 0% commission. If Classory collects for you, a flat 5% fee applies.'],['Can my students pay with UPI?','Yes. Classory supports UPI payments and Autopay through connected payment providers.'],['What does it cost to start?','Start with a 14-day free trial, no card needed. Plans start at ₹1,499 per month.'],['Is there an AI assistant?','Clay is included on every plan to help create teaching materials and answer student questions.']].map(([q,a])=><details key={q}><summary>{q}<span>+</span></summary><p>{a}</p></details>)}</div></section>

      <section className="final-cta"><div className="cta-orb"/><span className="eyebrow">YOUR ACADEMY. YOUR STUDENTS. YOUR MONEY.</span><h2>Make room for what you love teaching.</h2><p>Start free for 14 days, no card needed. From ₹1,499/mo after that, cancel anytime.</p><div><Link className="button button-light" to={signupUrl}>Start free trial <ArrowRight size={15}/></Link><Link className="cta-login" to="/login">Sign in</Link></div><small><Check size={13}/> Your own brand <Check size={13}/> Clay on every plan <Check size={13}/> Help moving your students over</small></section>

      <footer className="marketing-footer" id="footer"><div className="footer-brand"><Link to="/" className="marketing-brand"><span className="brand-icon"><GraduationCap size={21}/></span><span>classory<span className="brand-dot">.</span></span></Link><p>The all-in-one platform to build, teach, and sell — on your own brand. One classroom, millions of stories.</p></div><div><h4>Product</h4><a href="#features">Features</a><a href="#pricing">Pricing</a><a href="#proof">Trusted creators</a></div><div><h4>Creators</h4><a href="#pricing">Solo creators</a><a href="#features">Teachers</a><a href="#features">Coaching academies</a></div><div><h4>Institutions</h4><a href="#features">For schools</a><a href="#features">For universities</a><a href="#pricing">Enterprise</a></div><div><h4>Company</h4><a href="#about">About</a><a href="mailto:hello@classory.app">Contact</a><Link to="/login">Log in</Link></div><div className="footer-bottom"><span>© 2026 Classory by Incrix. All rights reserved.</span><span>Made for creators, teachers & academies.</span><a href="#home">Back to top ↑</a></div></footer>
    </main>
  );
};
