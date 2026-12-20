import uuid

from sqlalchemy.orm import Session

from app.core import email as mail
from app.models.notification import Notification
from app.models.user import User


def notify(db: Session, user_id: str, title: str, message: str | None = None, link: str | None = None,
           kind: str | None = None, email: str | None = None, rows=None) -> None:
    """Create an in-app notification; with ``email`` (decision|approval|comment) also queue an email."""
    db.add(Notification(id=str(uuid.uuid4()), user_id=user_id, title=title, message=message, link=link, kind=kind))
    if email:
        mail.enqueue(db, db.get(User, user_id), email, f"FinFlow: {title}", title, [message or ""], link, rows=rows)


def approvers_for(db: Session, employee: User, awaiting: str) -> list[User]:
    """Users who should act next: the manager (and active delegate) or every admin."""
    from app.core.time import utcnow

    if awaiting == "MANAGER" and employee.manager_id and employee.manager and employee.manager.is_active:
        manager = employee.manager
        people = [manager]
        if manager.delegate_id and manager.delegate_until and manager.delegate_until >= utcnow().date():
            delegate = db.get(User, manager.delegate_id)
            if delegate and delegate.is_active:
                people.append(delegate)
        return people
    return db.query(User).filter(User.role == "ADMIN", User.is_active.is_(True)).all()


def notify_approvers(db: Session, employee: User, awaiting: str, title: str, message: str, link: str, kind: str) -> None:
    for person in approvers_for(db, employee, awaiting):
        notify(db, person.id, title, message, link, kind, email="approval")
