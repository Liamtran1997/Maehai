from django.db import models


class ShippingMethod(models.Model):
    """How the customer gets the goods. Fee is free (pickup) or quoted by staff per order."""

    class Kind(models.TextChoices):
        PICKUP = "pickup", "Pickup"
        CARRIER = "carrier", "Carrier (bus, train, plane)"
        PARCEL = "parcel", "Parcel to the door"

    code = models.SlugField(unique=True)
    name = models.CharField(max_length=100)
    name_en = models.CharField(max_length=100, blank=True)
    kind = models.CharField(max_length=10, choices=Kind.choices)
    description = models.CharField(max_length=300, blank=True)
    description_en = models.CharField(max_length=300, blank=True)
    branch = models.ForeignKey("inventory.Branch", null=True, blank=True, on_delete=models.SET_NULL, related_name="+", help_text="Pickup methods: the branch the customer collects from")
    is_active = models.BooleanField(default=True)
    sort_order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["sort_order", "name"]

    @property
    def requires_address(self) -> bool:
        return self.kind == self.Kind.PARCEL

    @property
    def fee_is_quoted(self) -> bool:
        """Staff tell the customer the fee after the order is placed (matches how the shop works today)."""
        return self.kind != self.Kind.PICKUP

    def __str__(self) -> str:
        return self.name


class ClosedDay(models.Model):
    """A day on which nothing is handed over or sent, besides Sundays. Chosen in the back office."""

    day = models.DateField(unique=True)
    note = models.CharField(max_length=100, blank=True, help_text="Why, for the staff")
    created_by = models.CharField(max_length=150, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["day"]

    def __str__(self) -> str:
        return self.day.isoformat()
