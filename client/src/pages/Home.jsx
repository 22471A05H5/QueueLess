import { Link } from "react-router-dom";
import "../styles/home.css";

const steps = [
  {
    number: "01",
    title: "Register",
    description: "Create your account in just a few simple steps.",
  },
  {
    number: "02",
    title: "Get your token",
    description: "Join the clinic queue and receive your place in line.",
  },
  {
    number: "03",
    title: "Track your position",
    description: "See your queue position and know when your turn is near.",
  },
];

function Home() {
  return (
    <main>
      <section className="hero">
        <div className="hero-content">
          <p className="eyebrow">A simpler way to wait</p>
          <h1>Less waiting. More care.</h1>
          <p className="hero-description">
            QueueLess helps make clinic visits easier. Join the queue and keep
            track of your place, without the guesswork.
          </p>
          <div className="button-row">
            <Link className="button button-primary" to="/register">
              Get Started
            </Link>
            <Link className="button button-secondary" to="/login">
              Login
            </Link>
          </div>
        </div>
      </section>

      <section className="steps-section" aria-labelledby="steps-heading">
        <p className="eyebrow">Simple from the start</p>
        <h2 id="steps-heading">Your visit in three steps</h2>
        <div className="steps-grid">
          {steps.map((step) => (
            <article className="step-card" key={step.number}>
              <span className="step-number">{step.number}</span>
              <h3>{step.title}</h3>
              <p>{step.description}</p>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}

export default Home;
