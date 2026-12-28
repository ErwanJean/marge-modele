/** La planche d'une page : le premier panneau, qui porte son chiffre clé. Une seule par page. */
export const Planche = ({ className = '', children, ...p }) => (
  <section className={`planche ${className}`.trim()} {...p}>
    {children}
  </section>
);
