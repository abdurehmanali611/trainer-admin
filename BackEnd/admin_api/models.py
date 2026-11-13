from django.contrib.auth.hashers import make_password
from django.db import models
from django.utils import timezone


class TrainerManager(models.Manager):
    def get_by_natural_key(self, username):
        return self.get(**{self.model.USERNAME_FIELD: username})

    def create_user(self, username, email=None, password=None, **extra_fields):
        extra_fields.setdefault("is_staff", False)
        extra_fields.setdefault("is_superuser", False)
        extra_fields.setdefault("is_active", True)
        extra_fields.setdefault("date_joined", timezone.now())
        extra_fields.setdefault("created_at", timezone.now())
        user = self.model(username=username, email=email, **extra_fields)
        user.password = make_password(password) if password else ""
        user.save()
        return user

    def create_superuser(self, username, email=None, password=None, **extra_fields):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        return self.create_user(username, email, password, **extra_fields)


class Trainer(models.Model):
    objects = TrainerManager()

    id = models.BigAutoField(primary_key=True)
    password = models.CharField(max_length=128)
    last_login = models.DateTimeField(null=True, blank=True)
    is_superuser = models.BooleanField(default=False)
    username = models.CharField(max_length=150, unique=True)
    first_name = models.CharField(max_length=150, blank=True)
    last_name = models.CharField(max_length=150, blank=True)
    is_staff = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    date_joined = models.DateTimeField(default=timezone.now)
    email = models.EmailField(unique=True)
    full_name = models.CharField(max_length=150, blank=True)
    phone = models.CharField(max_length=32, blank=True)
    gym_name = models.CharField(max_length=150, blank=True)
    inactive_days_threshold = models.PositiveIntegerField(default=7)
    telebirr_number = models.CharField(max_length=64, blank=True)
    bank_name = models.CharField(max_length=120, blank=True)
    bank_account_name = models.CharField(max_length=120, blank=True)
    bank_account_number = models.CharField(max_length=64, blank=True)
    cash_note = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        managed = False
        db_table = "accounts_trainer"

    USERNAME_FIELD = "username"
    REQUIRED_FIELDS = ["email"]

    @property
    def is_anonymous(self) -> bool:
        return False

    @property
    def is_authenticated(self) -> bool:
        return True

    def __str__(self) -> str:
        return self.gym_name or self.full_name or self.username


class Client(models.Model):
    id = models.BigAutoField(primary_key=True)
    trainer = models.ForeignKey(Trainer, on_delete=models.CASCADE, related_name="clients")
    name = models.CharField(max_length=150)
    phone = models.CharField(max_length=32)
    email = models.EmailField()
    # Feature 2: OTPs are longer alphanumerics + specials (trainer owns schema).
    otp = models.CharField(max_length=16, unique=True)
    credential = models.CharField(max_length=128, blank=True)
    must_change_credential = models.BooleanField(default=True)
    mode = models.CharField(max_length=16, default="paid")
    goals = models.JSONField(default=list, blank=True)
    medical_history = models.TextField(blank=True)
    emergency_contact = models.CharField(max_length=255, blank=True)
    current_weight = models.FloatField(null=True, blank=True)
    target_weight = models.FloatField(null=True, blank=True)
    body_fat = models.FloatField(null=True, blank=True)
    avatar_url = models.URLField(blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(default=timezone.now)

    class Meta:
        managed = False
        db_table = "fitness_client"
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return self.name


class Session(models.Model):
    id = models.BigAutoField(primary_key=True)
    trainer = models.ForeignKey(Trainer, on_delete=models.CASCADE, related_name="sessions")
    client = models.ForeignKey(Client, on_delete=models.CASCADE, related_name="sessions")
    date = models.DateField()
    time = models.TimeField()
    duration_minutes = models.PositiveIntegerField(default=60)
    status = models.CharField(max_length=16, default="scheduled")
    notes = models.TextField(blank=True)
    is_online = models.BooleanField(default=False)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        managed = False
        db_table = "fitness_session"

    def __str__(self) -> str:
        return f"{self.date} {self.time}"


class PricingPlan(models.Model):
    id = models.BigAutoField(primary_key=True)
    setup_fee_etb = models.DecimalField(max_digits=12, decimal_places=2, default=15000)
    quarterly_fee_etb = models.DecimalField(max_digits=12, decimal_places=2, default=5000)
    description = models.CharField(max_length=255, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(default=timezone.now)

    class Meta:
        managed = False
        db_table = "platform_billing_pricingplan"
        ordering = ["-is_active", "-updated_at"]

    def __str__(self) -> str:
        return f"Plan {self.setup_fee_etb} / {self.quarterly_fee_etb}"


class SalesAgent(models.Model):
    id = models.BigAutoField(primary_key=True)
    name = models.CharField(max_length=120)
    phone = models.CharField(max_length=32, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        managed = False
        db_table = "platform_billing_salesagent"
        ordering = ["name"]

    def __str__(self) -> str:
        return self.name


class TrainerBilling(models.Model):
    id = models.BigAutoField(primary_key=True)
    trainer = models.OneToOneField(
        Trainer, on_delete=models.CASCADE, related_name="platform_billing"
    )
    sales_agent = models.ForeignKey(
        SalesAgent, null=True, blank=True, on_delete=models.SET_NULL, related_name="trainers"
    )
    setup_fee_etb = models.DecimalField(max_digits=12, decimal_places=2, default=15000)
    quarterly_fee_etb = models.DecimalField(max_digits=12, decimal_places=2, default=5000)
    setup_fee_paid = models.BooleanField(default=False)
    setup_channel = models.CharField(max_length=64, blank=True)
    setup_transaction_ref = models.CharField(max_length=120, blank=True)
    setup_submitted_at = models.DateTimeField(null=True, blank=True)
    setup_approved_at = models.DateTimeField(null=True, blank=True)
    free_trial_ends_at = models.DateField(null=True, blank=True)
    paid_until = models.DateField(null=True, blank=True)
    paid_quarters_count = models.PositiveIntegerField(default=0)
    billing_hold = models.BooleanField(default=False)
    is_illustration = models.BooleanField(default=False)
    billing_notes = models.TextField(blank=True)
    billing_started_at = models.DateField(null=True, blank=True)
    account_status = models.CharField(max_length=16, default="active")
    status_reason = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(default=timezone.now)

    class Meta:
        managed = False
        db_table = "platform_billing_trainerbilling"

    def __str__(self) -> str:
        return f"Billing for {self.trainer}"


class PlatformPayment(models.Model):
    id = models.BigAutoField(primary_key=True)
    trainer = models.ForeignKey(Trainer, on_delete=models.CASCADE, related_name="platform_payments")
    kind = models.CharField(max_length=16)
    amount_etb = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    channel = models.CharField(max_length=64, blank=True)
    transaction_ref = models.CharField(max_length=120, blank=True)
    status = models.CharField(max_length=16, default="pending")
    source = models.CharField(max_length=16, default="trainer_app")
    submitted_at = models.DateTimeField(default=timezone.now)
    reviewed_at = models.DateTimeField(null=True, blank=True)
    review_note = models.CharField(max_length=255, blank=True)
    reviewed_by = models.ForeignKey(
        Trainer, null=True, blank=True, on_delete=models.SET_NULL, related_name="reviewed_payments"
    )
    period_start = models.DateField(null=True, blank=True)
    period_end = models.DateField(null=True, blank=True)

    class Meta:
        managed = False
        db_table = "platform_billing_platformpayment"
        ordering = ["-submitted_at"]

    def __str__(self) -> str:
        return f"{self.kind} {self.amount_etb} for {self.trainer}"


class AdminAuditLog(models.Model):
    id = models.BigAutoField(primary_key=True)
    actor = models.ForeignKey(
        Trainer, null=True, blank=True, on_delete=models.SET_NULL, related_name="audit_logs"
    )
    action = models.CharField(max_length=120)
    target_trainer = models.ForeignKey(
        Trainer, null=True, blank=True, on_delete=models.SET_NULL, related_name="audit_targets"
    )
    target_label = models.CharField(max_length=255, blank=True)
    reason = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        managed = False
        db_table = "platform_billing_adminauditlog"
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.action} {self.target_label}"


class AdminChatMessage(models.Model):
    id = models.BigAutoField(primary_key=True)
    trainer = models.ForeignKey(
        Trainer, on_delete=models.CASCADE, related_name="platform_chat_messages"
    )
    sender = models.CharField(max_length=8)
    body = models.TextField(blank=True)
    image_url = models.URLField(blank=True)
    media_urls = models.JSONField(default=list, blank=True)
    is_broadcast = models.BooleanField(default=False)
    broadcast_id = models.CharField(max_length=40, blank=True, db_index=True)
    trainer_read_at = models.DateTimeField(null=True, blank=True)
    admin_read_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        managed = False
        db_table = "platform_billing_adminchatmessage"
        ordering = ["created_at"]

    def __str__(self) -> str:
        return f"{self.sender}: {self.body[:40]}"
