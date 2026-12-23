import { contactInfo } from "@/lib/legal";
import { Icon } from "../dashboard/Icon";

// Big call / message / email buttons from CONTACT_PHONE, CONTACT_FACEBOOK and CONTACT_EMAIL.
export function ContactUs() {
  const { phone, facebook, email } = contactInfo();
  if (!phone && !facebook && !email) {
    return <p className="note err-note">Холбоо барих мэдээлэл тохируулаагүй байна (CONTACT_PHONE, CONTACT_FACEBOOK, CONTACT_EMAIL).</p>;
  }
  return (
    <ul className="contact">
      {phone && (
        <li>
          <a href={`tel:${phone.replace(/[^\d+]/g, "")}`}>
            <Icon name="phone" size={26} />
            <span><strong>{phone}</strong>Залгах</span>
          </a>
        </li>
      )}
      {facebook && (
        <li>
          <a href={facebook} target="_blank" rel="noreferrer">
            <Icon name="chat" size={26} />
            <span><strong>Facebook</strong>Мессеж бичих</span>
          </a>
        </li>
      )}
      {email && (
        <li>
          <a href={`mailto:${email}`}>
            <Icon name="send" size={26} />
            <span><strong>{email}</strong>Имэйл бичих</span>
          </a>
        </li>
      )}
    </ul>
  );
}
